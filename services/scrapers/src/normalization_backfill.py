from __future__ import annotations

import argparse
import os
import re
import time
from hashlib import sha256

from scraper_core.contracts import ScrapedProduct
from scraper_core.llm import NORMALIZATION_VERSION, EnrichmentResult, enrich_products, offer_key, trusted_suggestion
from scraper_core.repository import candidate_identity_compatible, deterministic_name, identity_tokens, invalid_product_title, normalized_url, offer_condition, slugify


def load_batch(connection: object, category: str, limit: int, deferred: set[str]) -> list[tuple[object, ...]]:
    with connection.cursor() as cursor:
        cursor.execute(
            """select o.vendor_key
               from product_offers o
               join canonical_products p on p.id=o.canonical_product_id
               left join vendor_offer_mappings m
                 on m.vendor_key=o.vendor_key and m.vendor_source_id=o.source_id
                and m.normalization_version=%s
               where o.is_published and m.vendor_source_id is null and (%s='all' or p.category=%s)
                 and concat(o.vendor_key, ':', o.source_id) <> all(%s)
                 and not exists (select 1 from vendor_offer_mappings invalid where invalid.vendor_key=o.vendor_key and invalid.vendor_source_id=o.source_id and invalid.normalization_version='invalid-title')
               order by o.vendor_key limit 1""",
            (NORMALIZATION_VERSION, category, category, list(deferred)),
        )
        vendor_row = cursor.fetchone()
        if not vendor_row:
            return []
        cursor.execute(
            """select o.id, o.vendor_key, o.source_id, o.title, o.url, o.price, o.currency,
                      o.availability, o.warranty, o.image_url, o.canonical_product_id, p.category
               from product_offers o
               join canonical_products p on p.id=o.canonical_product_id
               left join vendor_offer_mappings m
                 on m.vendor_key=o.vendor_key and m.vendor_source_id=o.source_id
                and m.normalization_version=%s
               where o.is_published and m.vendor_source_id is null and o.vendor_key=%s
                 and (%s='all' or p.category=%s)
                 and concat(o.vendor_key, ':', o.source_id) <> all(%s)
                 and not exists (select 1 from vendor_offer_mappings invalid where invalid.vendor_key=o.vendor_key and invalid.vendor_source_id=o.source_id and invalid.normalization_version='invalid-title')
               order by o.source_id limit %s""",
            (NORMALIZATION_VERSION, vendor_row[0], category, category, list(deferred), limit),
        )
        return cursor.fetchall()


def as_product(row: tuple[object, ...]) -> ScrapedProduct:
    return ScrapedProduct(
        source_id=str(row[2]), name=str(row[3]), vendor=str(row[1]), category=str(row[11]),
        current_price=float(row[5]) if row[5] is not None else None,
        price_low=float(row[5]) if row[5] is not None else None,
        price_high=float(row[5]) if row[5] is not None else None,
        currency=str(row[6]).strip(), available=None, availability=str(row[7]),
        warranty=str(row[8]) if row[8] else None, link=str(row[4]), image_url=str(row[9]) if row[9] else None,
    )


def candidate_context(connection: object, products: list[ScrapedProduct]) -> dict[str, list[dict[str, str]]]:
    categories = sorted({product.category for product in products})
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
            target_tokens = identity_tokens(str(title))
            if not candidate_identity_compatible(product.name, str(title)):
                continue
            union = source_tokens | target_tokens
            score = len(source_tokens & target_tokens) / len(union) if union else 0
            if score >= 0.25:
                scored.append((score, str(candidate_id), str(title)))
        scored.sort(reverse=True)
        result[offer_key(product)] = [{"id": candidate_id, "name": title[:160]} for _, candidate_id, title in scored[:8]]
    return result


def repair_existing_metadata(connection: object) -> None:
    with connection.cursor() as cursor:
        cursor.execute(
            "select vendor_key, vendor_source_id, original_title from vendor_offer_mappings where identity_signature is null"
        )
        for vendor, source_id, title in cursor.fetchall():
            condition = offer_condition(str(title))
            cursor.execute(
                """update vendor_offer_mappings set identity_signature=%s, offer_condition=%s
                   where vendor_key=%s and vendor_source_id=%s""",
                (" ".join(sorted(identity_tokens(str(title)))), condition, vendor, source_id),
            )
            cursor.execute(
                "update product_offers set offer_condition=%s where vendor_key=%s and source_id=%s",
                (condition, vendor, source_id),
            )
    connection.commit()


def quarantine_malformed_offers(connection: object) -> int:
    with connection.cursor() as cursor:
        cursor.execute(
            """select o.id, o.vendor_key, o.source_id, o.title
               from product_offers o
               where o.is_published
                  or exists (
                    select 1 from vendor_offer_mappings m
                    where m.vendor_key=o.vendor_key and m.vendor_source_id=o.source_id
                      and (m.is_active or m.normalization_version<>'invalid-title')
                  )"""
        )
        malformed = [
            (offer_id, vendor, source_id)
            for offer_id, vendor, source_id, title in cursor.fetchall()
            if invalid_product_title(str(title))
        ]
        for offer_id, vendor, source_id in malformed:
            cursor.execute("update product_offers set is_published=false where id=%s", (offer_id,))
            cursor.execute(
                "update vendor_offer_mappings set is_active=false, normalization_version='invalid-title' where vendor_key=%s and vendor_source_id=%s",
                (vendor, source_id),
            )
        affected_vendors = sorted({str(vendor) for _, vendor, _ in malformed})
        if affected_vendors:
            cursor.execute(
                """update scraper_vendors v
                   set listing_count=(
                     select count(*) from product_offers o
                     where o.vendor_key=v.vendor_key and o.is_published
                   ), updated_at=now()
                   where v.vendor_key = any(%s)""",
                (affected_vendors,),
            )
    connection.commit()
    return len(malformed)


def apply_batch(connection: object, rows: list[tuple[object, ...]], enrichment: EnrichmentResult, candidates: dict[str, list[dict[str, str]]]) -> int:
    by_offer = {str(item.get("offer_key")): item for item in enrichment.items}
    applied = 0
    with connection.cursor() as cursor:
        for row in rows:
            product = as_product(row)
            suggestion = by_offer.get(offer_key(product))
            trusted = bool(suggestion and trusted_suggestion(suggestion))
            canonical_name = str(suggestion["canonical_name"]).strip()[:160] if trusted else deterministic_name(product.name)
            if not canonical_name:
                canonical_name = product.name[:160]
            match_id = str(suggestion.get("match_id", "new")) if trusted else "new"
            allowed_ids = {item["id"] for item in candidates.get(offer_key(product), [])}
            if trusted and match_id != "new" and match_id not in allowed_ids:
                raise RuntimeError("Gemma returned an unapproved canonical candidate")
            if trusted and match_id != "new" and match_id in allowed_ids:
                cursor.execute("select id from canonical_products where id::text=%s and category=%s", (match_id, product.category))
                existing = cursor.fetchone()
                if not existing:
                    raise RuntimeError("approved canonical candidate no longer exists")
                canonical_id = existing[0]
            else:
                identity_hash = sha256(f"{product.vendor}:{product.source_id}".encode()).hexdigest()[:12]
                canonical_key = slugify(f"{canonical_name}-{identity_hash}")
                cursor.execute(
                    """select 1 from vendor_offer_mappings
                       where canonical_product_id=%s and not (vendor_key=%s and vendor_source_id=%s)
                       limit 1""",
                    (row[10], product.vendor, product.source_id),
                )
                current_is_claimed = cursor.fetchone() is not None
                if current_is_claimed:
                    stable_suffix = sha256(f"{product.category}:{canonical_key}".encode()).hexdigest()[:10]
                    cursor.execute(
                        """insert into canonical_products (slug, canonical_key, title, category, specs, is_bundle)
                           values (%s,%s,%s,%s,'{}'::jsonb,%s)
                           returning id""",
                        (slugify(f"{product.category}-{canonical_key}-{stable_suffix}"), canonical_key, canonical_name,
                         product.category, "bundle" in product.name.lower()),
                    )
                    canonical_id = cursor.fetchone()[0]
                else:
                    canonical_id = row[10]
                    cursor.execute(
                        "update canonical_products set title=%s, canonical_key=%s, brand=null, model=null, updated_at=now() where id=%s",
                        (canonical_name, canonical_key, canonical_id),
                    )
            cursor.execute("update product_offers set canonical_product_id=%s where id=%s", (canonical_id, row[0]))
            cursor.execute(
                """insert into vendor_offer_mappings
                   (vendor_key, normalized_url, vendor_source_id, canonical_product_id, original_title,
                    title_fingerprint, identity_signature, offer_condition, normalization_source, normalization_version, confidence, is_active)
                   values (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,true)
                   on conflict (vendor_key, vendor_source_id) do update set
                     normalized_url=excluded.normalized_url, canonical_product_id=excluded.canonical_product_id,
                     original_title=excluded.original_title, title_fingerprint=excluded.title_fingerprint, identity_signature=excluded.identity_signature, offer_condition=excluded.offer_condition,
                     normalization_source=excluded.normalization_source, normalization_version=excluded.normalization_version,
                     confidence=excluded.confidence, is_active=true, last_seen_at=now()""",
                (product.vendor, normalized_url(product.link), product.source_id, canonical_id, product.name,
                 sha256(product.name.encode()).hexdigest(), " ".join(sorted(identity_tokens(product.name))), offer_condition(product.name), "gemma" if trusted else "deterministic",
                 NORMALIZATION_VERSION if trusted else "unresolved", float(suggestion["confidence"]) if trusted else None),
            )
            cursor.execute("update product_offers set offer_condition=%s where id=%s", (offer_condition(product.name), row[0]))
            applied += 1
        cursor.execute(
            """insert into llm_enrichment_attempts
               (vendor_key, model, prompt_version, input_hash, item_count, input_tokens, output_tokens, latency_ms, status)
               values (%s,%s,%s,%s,%s,%s,%s,%s,'succeeded')""",
            (as_product(rows[0]).vendor, enrichment.model, NORMALIZATION_VERSION,
             enrichment.input_hash or "unavailable", len(rows), enrichment.input_tokens,
             enrichment.output_tokens, enrichment.latency_ms),
        )
    connection.commit()
    return applied


def main() -> None:
    parser = argparse.ArgumentParser(description="Normalize unmapped vendor offers in resumable Gemma batches")
    parser.add_argument("--category", default="all")
    parser.add_argument("--batch-size", type=int, default=12)
    parser.add_argument("--until-done", action="store_true")
    parser.add_argument("--report-only", action="store_true")
    parser.add_argument("--check", action="store_true", help="Verify the target database is ready for deployment")
    args = parser.parse_args()
    if not os.getenv("DATABASE_URL"):
        raise SystemExit("DATABASE_URL is required")
    if not args.check and not os.getenv("GEMINI_API_KEY"):
        raise SystemExit("GEMINI_API_KEY is required")
    os.environ["ENABLE_LLM_ENRICHMENT"] = "1"
    import psycopg  # type: ignore[import-not-found]
    with psycopg.connect(os.environ["DATABASE_URL"]) as connection:
        with connection.cursor() as cursor:
            cursor.execute("select to_regclass('public.schema_migrations')")
            migration_table_ready = cursor.fetchone()[0] is not None
            migration_ready = False
            if migration_table_ready:
                cursor.execute("select 1 from schema_migrations where version='0008_offer_identity_and_condition'")
                migration_ready = cursor.fetchone() is not None
            if not migration_ready:
                print({"migration_ready": False, "unresolved_offers": None})
                raise SystemExit(1)
            cursor.execute(
                """select count(*) from product_offers o
                   left join vendor_offer_mappings m
                     on m.vendor_key=o.vendor_key and m.vendor_source_id=o.source_id
                   where o.is_published and (
                     m.vendor_source_id is null
                     or m.normalization_version<>%s
                     or m.normalization_source<>'gemma'
                     or m.confidence is null or m.confidence<0.8
                     or m.identity_signature is null or btrim(m.identity_signature)=''
                     or not m.is_active
                   )""",
                (NORMALIZATION_VERSION,),
            )
            unresolved = int(cursor.fetchone()[0])
        if args.check:
            print({"migration_ready": migration_ready, "unresolved_offers": unresolved})
            if unresolved:
                raise SystemExit(1)
            return
        if not args.report_only:
            repair_existing_metadata(connection)
            quarantined = quarantine_malformed_offers(connection)
            if quarantined:
                print({"quarantined_malformed_offers": quarantined}, flush=True)
        deferred: set[str] = set()
        while True:
            rows = load_batch(connection, args.category, max(1, min(args.batch_size, 8)), deferred)
            if not rows:
                break
            products = [as_product(row) for row in rows]
            candidates = candidate_context(connection, products)
            result = enrich_products(products, candidates)
            retries = 0
            while result.status != "succeeded" and retries < 2:
                retries += 1
                time.sleep(15)
                result = enrich_products(products, candidates)
            if result.status != "succeeded":
                raise SystemExit(f"Gemma normalization stopped after 3 attempts: {result.status}")
            applied = 0 if args.report_only else apply_batch(connection, rows, result, candidates)
            preview = [
                {
                    "original": as_product(row).name,
                    "canonical": next(
                        (str(item.get("canonical_name")) for item in result.items if item.get("offer_key") == offer_key(as_product(row))),
                        deterministic_name(as_product(row).name),
                    ),
                    "match_id": next(
                        (str(item.get("match_id")) for item in result.items if item.get("offer_key") == offer_key(as_product(row))),
                        "unresolved",
                    ),
                    "confidence": next(
                        (float(item.get("confidence", 0) or 0) for item in result.items if item.get("offer_key") == offer_key(as_product(row))),
                        0,
                    ),
                }
                for row in rows[:5]
            ]
            print({"model": result.model, "vendor": as_product(rows[0]).vendor, "received": len(rows), "suggested": len(result.items), "applied": applied, "preview": preview}, flush=True)
            trusted_count = sum(1 for item in result.items if trusted_suggestion(item))
            if trusted_count < len(rows):
                trusted_keys = {str(item.get("offer_key")) for item in result.items if trusted_suggestion(item)}
                deferred.update(
                    f"{product.vendor}:{product.source_id}"
                    for product in products if offer_key(product) not in trusted_keys
                )
                print({"deferred_for_review": len(deferred)}, flush=True)
            if args.report_only or not args.until_done:
                break
            time.sleep(10)
        if deferred:
            print({"review_required": len(deferred)}, flush=True)


if __name__ == "__main__":
    main()
