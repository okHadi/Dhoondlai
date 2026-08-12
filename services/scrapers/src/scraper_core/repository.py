from __future__ import annotations

import os
import re
import uuid
from hashlib import sha256
from dataclasses import dataclass
from datetime import datetime, timezone
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

from .contracts import ScrapedProduct
from .llm import NORMALIZATION_VERSION, EnrichmentResult, offer_key, trusted_suggestion


@dataclass(frozen=True)
class RunLease:
    run_id: str
    generation: int
    previous_listing_count: int = 0


class SupersededRunError(RuntimeError):
    """The run started before a newer generation for the same vendor."""


class UnsafeSnapshotError(RuntimeError):
    """A complete scrape dropped too many records to replace a snapshot safely."""


class ProductRepository:
    def start_run(self, vendor: str) -> RunLease | None:
        del vendor
        return None

    def products_requiring_enrichment(self, vendor: str, products: list[ScrapedProduct]) -> list[ScrapedProduct]:
        del vendor
        return products

    def normalization_candidates(self, products: list[ScrapedProduct]) -> dict[str, list[dict[str, str]]]:
        del products
        return {}

    def save_run(self, vendor: str, products: list[ScrapedProduct], complete: bool, lease: RunLease | None = None, enrichment: EnrichmentResult | None = None) -> tuple[int, int]:
        del vendor, products, complete, lease, enrichment
        raise NotImplementedError

    def mark_borked(self, vendor: str, lease: RunLease | None, message: str) -> None:
        del vendor, lease, message

    def record_enrichment(self, vendor: str, result: EnrichmentResult, item_count: int) -> None:
        del vendor, result, item_count


class MemoryProductRepository(ProductRepository):
    def __init__(self) -> None:
        self.items: dict[str, ScrapedProduct] = {}
        self.generations: dict[str, int] = {}

    def start_run(self, vendor: str) -> RunLease:
        generation = self.generations.get(vendor, 0) + 1
        self.generations[vendor] = generation
        previous_listing_count = sum(1 for key in self.items if key.startswith(f"{vendor}:"))
        return RunLease(run_id=str(uuid.uuid4()), generation=generation, previous_listing_count=previous_listing_count)

    def save_run(self, vendor: str, products: list[ScrapedProduct], complete: bool, lease: RunLease | None = None, enrichment: EnrichmentResult | None = None) -> tuple[int, int]:
        del enrichment
        if lease and self.generations.get(vendor) != lease.generation:
            raise SupersededRunError("superseded by a newer run")
        if not complete:
            return 0, 0
        if lease and lease.previous_listing_count >= 20 and len(products) < max(2, lease.previous_listing_count // 5):
            raise UnsafeSnapshotError(f"listing count dropped from {lease.previous_listing_count} to {len(products)}")
        inserted = 0
        updated = 0
        for product in products:
            key = f"{vendor}:{product.source_id}"
            if key in self.items:
                updated += 1
            else:
                inserted += 1
            self.items[key] = product
        return inserted, updated


RESERVED_SLUGS = {"processors", "graphics-cards", "memory", "storage", "motherboards"}

IGNORED_IDENTITY_WORDS = re.compile(r"\b(?:brand new|new|used|old|refurbished|renewed|open[ -]?box|box[ -]?pack|boxed|tray|oem|retail box|desktop processor|processor only)\b", re.I)


def slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")[:160]
    return f"{slug}-part" if slug in RESERVED_SLUGS else slug


def normalized_url(value: str) -> str:
    parsed = urlparse(value)
    query = urlencode([
        (key, item)
        for key, item in parse_qsl(parsed.query)
        if not (key.lower().startswith("utm_") or key.lower() in {"fbclid", "gclid", "ref", "referrer"})
    ])
    return urlunparse((parsed.scheme.lower(), parsed.netloc.lower(), parsed.path.rstrip("/") or "/", "", query, ""))


def deterministic_name(value: str) -> str:
    cleaned = IGNORED_IDENTITY_WORDS.sub(" ", value)
    cleaned = re.sub(r"\b\d+[ -]?(?:core|cores|thread|threads)\b", " ", cleaned, flags=re.I)
    cleaned = re.sub(r"\s*[-–|,:]+\s*$", "", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()[:160]


def invalid_product_title(value: str) -> bool:
    title = re.sub(r"\s+", " ", value).strip()
    lowered = title.lower()
    if len(title) < 5:
        return True
    if re.fullmatch(r"[-+]?\d[\d,.\s]*(?:%|/-)?", title):
        return True
    if re.fullmatch(r"(?:rs\.?|pkr)\s*\d[\d,.\s]*(?:/-)?", lowered):
        return True
    return lowered in {
        "add to cart",
        "buy now",
        "view product",
        "read more",
        "sold out",
        "out of stock",
    }


IDENTITY_STOP_WORDS = {
    "amd", "intel", "nvidia", "desktop", "laptop", "processor", "graphics", "card", "motherboard",
    "memory", "ram", "ssd", "hdd", "internal", "external", "gaming", "new", "used", "tray", "box",
    "pakistan", "with", "and", "for", "the", "edition", "high", "performance",
}


def identity_tokens(value: str) -> set[str]:
    return {
        token.lower() for token in re.findall(r"[a-z0-9]+(?:[.+-][a-z0-9]+)*", value.lower())
        if token.lower() not in IDENTITY_STOP_WORDS and (any(char.isdigit() for char in token) or len(token) >= 4)
    }


def candidate_identity_compatible(source_name: str, candidate_name: str) -> bool:
    """Reject candidate models whose exact digit-bearing identity is absent."""
    source = source_name.lower().replace("×", "x")
    candidate_numbers = {
        token for token in identity_tokens(candidate_name) if any(char.isdigit() for char in token)
    }
    return all(
        re.search(rf"(?<![a-z0-9]){re.escape(token)}(?![a-z0-9])", source) is not None
        for token in candidate_numbers
    )


def offer_condition(value: str) -> str:
    lowered = value.lower()
    if re.search(r"\b(?:refurbished|renewed)\b", lowered):
        return "refurbished"
    if re.search(r"\bopen[ -]?box\b", lowered):
        return "open_box"
    if re.search(r"\b(?:used|old)\b", lowered):
        return "used"
    if re.search(r"\b(?:new|brand new|box pack|sealed)\b", lowered):
        return "new"
    return "unknown"


@dataclass
class NeonProductRepository(ProductRepository):
    database_url: str
    display_name: str
    website_url: str
    stale_after_days: int = 7

    def start_run(self, vendor: str) -> RunLease:
        import psycopg  # type: ignore[import-not-found]

        run_id = str(uuid.uuid4())
        started_at = datetime.now(timezone.utc)
        with psycopg.connect(self.database_url) as connection:
            with connection.cursor() as cursor:
                cursor.execute(
                    """insert into scraper_vendors (vendor_key, display_name, lambda_function_name, website_url, enabled, stale_after_days, scrape_generation, last_attempt_at, last_status)
                       values (%s, %s, %s, %s, true, %s, 1, %s, 'running')
                       on conflict (vendor_key) do update set display_name=excluded.display_name, website_url=excluded.website_url, scrape_generation=scraper_vendors.scrape_generation + 1, last_attempt_at=excluded.last_attempt_at, last_status='running', updated_at=now()
                       returning scrape_generation, listing_count""",
                    (vendor, self.display_name, os.getenv("AWS_LAMBDA_FUNCTION_NAME", f"dhoondlai-{vendor}"), self.website_url, self.stale_after_days, started_at),
                )
                generation, previous_listing_count = cursor.fetchone()
                generation = int(generation)
                previous_listing_count = int(previous_listing_count or 0)
                cursor.execute("insert into scraper_runs (run_id, vendor_key, generation, status, started_at, invocation_source) values (%s, %s, %s, 'running', %s, %s)", (run_id, vendor, generation, started_at, os.getenv("SCRAPER_INVOCATION_SOURCE", "manual")))
        return RunLease(run_id=run_id, generation=generation, previous_listing_count=previous_listing_count)

    def products_requiring_enrichment(self, vendor: str, products: list[ScrapedProduct]) -> list[ScrapedProduct]:
        import psycopg  # type: ignore[import-not-found]

        identities = [(product.source_id, normalized_url(product.link)) for product in products]
        if not identities:
            return []
        source_ids = [identity[0] for identity in identities]
        urls = [identity[1] for identity in identities]
        with psycopg.connect(self.database_url) as connection:
            with connection.cursor() as cursor:
                cursor.execute(
                    """select vendor_source_id, normalized_url
                       from vendor_offer_mappings
                       where vendor_key=%s and normalization_version=%s
                         and (vendor_source_id = any(%s) or normalized_url = any(%s))""",
                    (vendor, NORMALIZATION_VERSION, source_ids, urls),
                )
                known_source_ids = {str(row[0]) for row in cursor.fetchall()}
                cursor.execute(
                    """select normalized_url from vendor_offer_mappings
                       where vendor_key=%s and normalization_version=%s and normalized_url = any(%s)""",
                    (vendor, NORMALIZATION_VERSION, urls),
                )
                known_urls = {str(row[0]) for row in cursor.fetchall()}
        return [
            product for product in products
            if product.source_id not in known_source_ids and normalized_url(product.link) not in known_urls
        ]

    def normalization_candidates(self, products: list[ScrapedProduct]) -> dict[str, list[dict[str, str]]]:
        import psycopg  # type: ignore[import-not-found]

        categories = sorted({product.category for product in products})
        if not categories:
            return {}
        with psycopg.connect(self.database_url) as connection:
            with connection.cursor() as cursor:
                cursor.execute(
                    """select distinct p.id::text, p.title, p.category
                       from canonical_products p
                       join vendor_offer_mappings m on m.canonical_product_id=p.id
                       where p.category = any(%s) and m.normalization_version=%s""",
                    (categories, NORMALIZATION_VERSION),
                )
                rows = cursor.fetchall()
        result: dict[str, list[dict[str, str]]] = {}
        for product in products:
            source_tokens = identity_tokens(product.name)
            scored: list[tuple[float, str, str]] = []
            for candidate_id, title, category in rows:
                if category != product.category:
                    continue
                candidate_tokens = identity_tokens(str(title))
                if not candidate_identity_compatible(product.name, str(title)):
                    continue
                union = source_tokens | candidate_tokens
                score = len(source_tokens & candidate_tokens) / len(union) if union else 0
                if score >= 0.25:
                    scored.append((score, str(candidate_id), str(title)))
            scored.sort(reverse=True)
            result[offer_key(product)] = [{"id": candidate_id, "name": title[:160]} for _, candidate_id, title in scored[:8]]
        return result

    def save_run(self, vendor: str, products: list[ScrapedProduct], complete: bool, lease: RunLease | None = None, enrichment: EnrichmentResult | None = None) -> tuple[int, int]:
        # psycopg is imported only inside the Lambda invocation. Dry-run and
        # fixture smoke paths never require a network database or driver.
        import psycopg  # type: ignore[import-not-found]

        lease = lease or self.start_run(vendor)
        assert lease is not None
        inserted = 0
        updated = 0
        published_count = 0
        superseded = False
        unsafe_snapshot = False
        with psycopg.connect(self.database_url) as connection:
            with connection.cursor() as cursor:
                cursor.execute("select scrape_generation from scraper_vendors where vendor_key=%s for update", (vendor,))
                current_generation = int(cursor.fetchone()[0])
                if current_generation != lease.generation:
                    cursor.execute("update scraper_runs set status='failed', finished_at=now(), error_message=%s where run_id=%s", ("superseded by a newer run", lease.run_id))
                    superseded = True
                elif complete and lease.previous_listing_count >= 20 and len(products) < max(2, lease.previous_listing_count // 5):
                    message = f"listing count dropped from {lease.previous_listing_count} to {len(products)}"
                    cursor.execute("update scraper_runs set status='failed', finished_at=now(), error_message=%s where run_id=%s", (message, lease.run_id))
                    cursor.execute("update scraper_vendors set last_status='failed', last_error=%s, updated_at=now() where vendor_key=%s", (message, vendor))
                    unsafe_snapshot = True
                elif complete:
                    cursor.execute("update product_offers set is_published=false where vendor_key=%s", (vendor,))
                    suggestions = {str(item.get("offer_key")): item for item in (enrichment.items if enrichment and enrichment.status == "succeeded" else [])}
                    for product in products:
                        offer_url = normalized_url(product.link)
                        cursor.execute(
                            "select canonical_product_id, normalized_url, vendor_source_id, identity_signature, normalization_version, normalization_source, confidence from vendor_offer_mappings where vendor_key=%s and vendor_source_id=%s",
                            (vendor, product.source_id),
                        )
                        source_mapping = cursor.fetchone()
                        cursor.execute(
                            "select canonical_product_id, normalized_url, vendor_source_id, identity_signature, normalization_version, normalization_source, confidence from vendor_offer_mappings where vendor_key=%s and normalized_url=%s",
                            (vendor, offer_url),
                        )
                        url_mapping = cursor.fetchone()
                        if source_mapping and url_mapping and source_mapping[2] != url_mapping[2]:
                            raise UnsafeSnapshotError(f"identity conflict for {vendor}/{product.source_id}; preserving the previous snapshot")
                        existing = source_mapping or url_mapping
                        mapping_was_final = bool(existing and existing[4] == NORMALIZATION_VERSION)
                        suggestion = suggestions.get(offer_key(product), {})
                        if not trusted_suggestion(suggestion):
                            suggestion = {}
                        canonical_name = str(suggestion.get("canonical_name") or deterministic_name(product.name))[:160]
                        canonical_key = slugify(canonical_name)
                        confidence = float(suggestion.get("confidence", 0)) if suggestion else None
                        source = "gemma" if suggestion else "deterministic"
                        mapping_version = NORMALIZATION_VERSION if suggestion else "unresolved"
                        if existing and not suggestion:
                            source = str(existing[5])
                            mapping_version = str(existing[4])
                            confidence = float(existing[6]) if existing[6] is not None else None
                        publish_offer = mapping_was_final or bool(suggestion)
                        if existing:
                            canonical_id = existing[0]
                            old_tokens = set(str(existing[3] or "").split())
                            new_tokens = identity_tokens(product.name)
                            if existing[4] == NORMALIZATION_VERSION and old_tokens and new_tokens:
                                similarity = len(old_tokens & new_tokens) / len(old_tokens | new_tokens)
                                if similarity < 0.5:
                                    raise UnsafeSnapshotError(f"material title identity change for {vendor}/{product.source_id}; preserving the previous snapshot")
                            if not source_mapping and url_mapping and existing[2] != product.source_id:
                                cursor.execute(
                                    "update vendor_offer_mappings set vendor_source_id=%s where vendor_key=%s and vendor_source_id=%s",
                                    (product.source_id, vendor, existing[2]),
                                )
                            if source_mapping and not url_mapping and existing[1] != offer_url:
                                cursor.execute(
                                    "update vendor_offer_mappings set normalized_url=%s where vendor_key=%s and vendor_source_id=%s",
                                    (offer_url, vendor, product.source_id),
                                )
                            # An unresolved offer is intentionally sent to
                            # Gemma again. Apply the reviewed result before the
                            # mapping is promoted to the final version.
                            if suggestion and existing[4] != NORMALIZATION_VERSION:
                                match_id = str(suggestion.get("match_id", "new"))
                                if match_id != "new":
                                    allowed_ids = set(
                                        enrichment.candidate_ids_by_offer.get(offer_key(product), ())
                                        if enrichment
                                        else ()
                                    )
                                    if match_id not in allowed_ids:
                                        raise UnsafeSnapshotError(f"Gemma returned an unapproved match id for {vendor}/{product.source_id}")
                                    cursor.execute(
                                        "select id from canonical_products where id::text=%s and category=%s",
                                        (match_id, product.category),
                                    )
                                    matched = cursor.fetchone()
                                    if not matched:
                                        raise UnsafeSnapshotError(f"Gemma returned an unapproved match id for {vendor}/{product.source_id}")
                                    canonical_id = matched[0]
                                else:
                                    cursor.execute(
                                        """select exists (
                                             select 1 from vendor_offer_mappings other
                                             where other.canonical_product_id=%s
                                               and not (other.vendor_key=%s and other.vendor_source_id=%s)
                                           )""",
                                        (canonical_id, vendor, product.source_id),
                                    )
                                    if cursor.fetchone()[0]:
                                        identity_hash = sha256(f"{vendor}:{product.source_id}".encode()).hexdigest()[:12]
                                        isolated_key = slugify(f"{canonical_name}-{identity_hash}")
                                        cursor.execute(
                                            """insert into canonical_products (slug, canonical_key, title, category, specs, is_bundle)
                                               values (%s, %s, %s, %s, '{}'::jsonb, %s)
                                               on conflict (category, canonical_key) do update set title=excluded.title, updated_at=now()
                                               returning id""",
                                            (
                                                slugify(f"{product.category}-{isolated_key}"),
                                                isolated_key,
                                                canonical_name,
                                                product.category,
                                                "bundle" in product.name.lower(),
                                            ),
                                        )
                                        canonical_id = cursor.fetchone()[0]
                                    else:
                                        cursor.execute(
                                            "update canonical_products set title=%s, updated_at=now() where id=%s",
                                            (canonical_name, canonical_id),
                                        )
                        else:
                            # A failed or low-confidence model response must not
                            # merge unrelated products. Keep a clean display
                            # name, but isolate this offer until it is reviewed.
                            match_id = str(suggestion.get("match_id", "new")) if suggestion else "new"
                            if suggestion and match_id != "new":
                                allowed_ids = set(
                                    enrichment.candidate_ids_by_offer.get(offer_key(product), ())
                                    if enrichment
                                    else ()
                                )
                                if match_id not in allowed_ids:
                                    raise UnsafeSnapshotError(f"Gemma returned an unapproved match id for {vendor}/{product.source_id}")
                                cursor.execute("select id from canonical_products where id::text=%s and category=%s", (match_id, product.category))
                                matched = cursor.fetchone()
                                if not matched:
                                    raise UnsafeSnapshotError(f"Gemma returned an unapproved match id for {vendor}/{product.source_id}")
                                canonical_id = matched[0]
                            else:
                                identity_hash = sha256(f"{vendor}:{product.source_id}".encode()).hexdigest()[:12]
                                canonical_key = slugify(f"{canonical_name}-{identity_hash}")
                                slug = slugify(f"{product.category}-{canonical_key}")
                                cursor.execute(
                                    """insert into canonical_products (slug, canonical_key, title, category, specs, is_bundle)
                                       values (%s, %s, %s, %s, '{}'::jsonb, %s)
                                       on conflict (category, canonical_key) do update set title=excluded.title, updated_at=now()
                                       returning id""",
                                    (slug, canonical_key, canonical_name, product.category, "bundle" in product.name.lower()),
                                )
                                canonical_id = cursor.fetchone()[0]
                        cursor.execute(
                            """insert into vendor_offer_mappings
                               (vendor_key, normalized_url, vendor_source_id, canonical_product_id, original_title, title_fingerprint, identity_signature, offer_condition, normalization_source, normalization_version, confidence, is_active, last_seen_generation, last_seen_at)
                               values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,true,%s,now())
                               on conflict (vendor_key, vendor_source_id) do update set normalized_url=excluded.normalized_url, canonical_product_id=excluded.canonical_product_id, original_title=excluded.original_title, title_fingerprint=excluded.title_fingerprint, identity_signature=excluded.identity_signature, offer_condition=excluded.offer_condition, normalization_source=excluded.normalization_source, normalization_version=excluded.normalization_version, confidence=excluded.confidence, is_active=true, last_seen_generation=excluded.last_seen_generation, last_seen_at=now()""",
                            (vendor, offer_url, product.source_id, canonical_id, product.name, sha256(product.name.encode()).hexdigest(), " ".join(sorted(identity_tokens(product.name))), offer_condition(product.name), source, mapping_version, confidence, lease.generation),
                        )
                        cursor.execute(
                            """insert into product_offers (canonical_product_id, vendor_key, source_id, title, url, image_url, price, currency, availability, offer_condition, warranty, observed_at, run_id, is_call_for_price, is_published)
                               values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, now(), %s, %s, %s)
                               on conflict (vendor_key, source_id) do update set canonical_product_id=excluded.canonical_product_id, title=excluded.title, url=excluded.url, image_url=excluded.image_url, price=excluded.price, availability=excluded.availability, offer_condition=excluded.offer_condition, warranty=excluded.warranty, observed_at=excluded.observed_at, run_id=excluded.run_id, is_published=excluded.is_published, updated_at=now()""",
                               (canonical_id, vendor, product.source_id, product.name, product.link, product.image_url, product.current_price, product.currency, product.availability, offer_condition(product.name), product.warranty, lease.run_id, product.availability == "call_for_price", publish_offer),
                        )
                        if publish_offer:
                            published_count += 1
                        if product.current_price is not None:
                            cursor.execute("insert into product_price_history (product_offer_id, price, currency, observed_at) select id, %s, %s, now() from product_offers where vendor_key=%s and source_id=%s on conflict do nothing", (product.current_price, product.currency, vendor, product.source_id))
                    cursor.execute("update scraper_runs set status='succeeded', finished_at=now(), records_scraped=%s, records_published=%s where run_id=%s", (len(products), published_count, lease.run_id))
                    cursor.execute("update vendor_offer_mappings set is_active=false where vendor_key=%s and last_seen_generation<>%s", (vendor, lease.generation))
                    cursor.execute("update scraper_vendors set last_success_at=now(), last_status='succeeded', last_error=null, last_failure_kind=null, publication_blocked=false, listing_count=%s, updated_at=now() where vendor_key=%s", (published_count, vendor))
                    inserted = len(products)
                elif not complete:
                    cursor.execute("update scraper_runs set status='failed', finished_at=now(), error_message=%s where run_id=%s", ("incomplete scrape", lease.run_id))
                    cursor.execute("update scraper_vendors set last_status='failed', last_error=%s, updated_at=now() where vendor_key=%s", ("incomplete scrape", vendor))
        if superseded:
            raise SupersededRunError("superseded by a newer run")
        if unsafe_snapshot:
            raise UnsafeSnapshotError("listing count dropped below the safe publication threshold")
        return inserted, updated

    def mark_borked(self, vendor: str, lease: RunLease | None, message: str) -> None:
        if lease is None:
            return
        import psycopg  # type: ignore[import-not-found]
        with psycopg.connect(self.database_url) as connection:
            with connection.cursor() as cursor:
                cursor.execute("select scrape_generation from scraper_vendors where vendor_key=%s for update", (vendor,))
                current_generation = int(cursor.fetchone()[0])
                if current_generation != lease.generation:
                    cursor.execute(
                        "update scraper_runs set status='failed', finished_at=now(), error_message=%s where run_id=%s",
                        ("superseded by a newer run", lease.run_id),
                    )
                    return
                cursor.execute("update scraper_runs set status='failed', finished_at=now(), error_message=%s where run_id=%s", (message, lease.run_id))
                cursor.execute("update scraper_vendors set last_status='failed', last_failure_kind='empty_parser', publication_blocked=true, last_error=%s, listing_count=0, updated_at=now() where vendor_key=%s", (message, vendor))

    def record_enrichment(self, vendor: str, result: EnrichmentResult, item_count: int) -> None:
        if not result.model:
            return
        import psycopg  # type: ignore[import-not-found]

        status = result.status if result.status in {"succeeded", "failed", "invalid", "quota_exhausted"} else "failed"
        with psycopg.connect(self.database_url) as connection:
            with connection.cursor() as cursor:
                cursor.execute(
                    """insert into llm_enrichment_attempts
                       (vendor_key, model, prompt_version, input_hash, item_count, input_tokens, output_tokens, latency_ms, status)
                       values (%s, %s, %s, %s, %s, %s, %s, %s, %s)""",
                    (vendor, result.model, NORMALIZATION_VERSION, result.input_hash or "unavailable", item_count, result.input_tokens, result.output_tokens, result.latency_ms, status),
                )


def repository_for(vendor: str, display_name: str, website_url: str, dry_run: bool) -> ProductRepository:
    if dry_run:
        return MemoryProductRepository()
    if not os.getenv("DATABASE_URL"):
        raise RuntimeError("DATABASE_URL is required for a persisted scraper run")
    return NeonProductRepository(os.environ["DATABASE_URL"], display_name, website_url)
