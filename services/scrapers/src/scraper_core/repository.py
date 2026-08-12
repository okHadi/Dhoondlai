from __future__ import annotations

import os
import re
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Iterable
from urllib.parse import urlparse

from .contracts import ScrapedProduct
from .llm import EnrichmentResult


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

    def save_run(self, vendor: str, products: list[ScrapedProduct], complete: bool, lease: RunLease | None = None) -> tuple[int, int]:
        del vendor, products, complete, lease
        raise NotImplementedError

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

    def save_run(self, vendor: str, products: list[ScrapedProduct], complete: bool, lease: RunLease | None = None) -> tuple[int, int]:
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


def slugify(value: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", value.lower()).strip("-")[:160]
    return f"{slug}-part" if slug in RESERVED_SLUGS else slug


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
                       values (%s, %s, %s, %s, false, %s, 1, %s, 'running')
                       on conflict (vendor_key) do update set display_name=excluded.display_name, website_url=excluded.website_url, scrape_generation=scraper_vendors.scrape_generation + 1, last_attempt_at=excluded.last_attempt_at, last_status='running', updated_at=now()
                       returning scrape_generation, listing_count""",
                    (vendor, self.display_name, os.getenv("AWS_LAMBDA_FUNCTION_NAME", f"dhoondlai-{vendor}"), self.website_url, self.stale_after_days, started_at),
                )
                generation, previous_listing_count = cursor.fetchone()
                generation = int(generation)
                previous_listing_count = int(previous_listing_count or 0)
                cursor.execute("insert into scraper_runs (run_id, vendor_key, generation, status, started_at, invocation_source) values (%s, %s, %s, 'running', %s, %s)", (run_id, vendor, generation, started_at, os.getenv("SCRAPER_INVOCATION_SOURCE", "manual")))
        return RunLease(run_id=run_id, generation=generation, previous_listing_count=previous_listing_count)

    def save_run(self, vendor: str, products: list[ScrapedProduct], complete: bool, lease: RunLease | None = None) -> tuple[int, int]:
        # psycopg is imported only inside the Lambda invocation. Dry-run and
        # fixture smoke paths never require a network database or driver.
        import psycopg  # type: ignore[import-not-found]

        lease = lease or self.start_run(vendor)
        assert lease is not None
        inserted = 0
        updated = 0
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
                    for product in products:
                        slug = slugify(product.name)
                        cursor.execute(
                            """insert into canonical_products (slug, title, category, specs, is_bundle)
                               values (%s, %s, %s, '{}'::jsonb, %s)
                               on conflict (slug) do update set title=excluded.title, category=excluded.category, updated_at=now()
                               returning id""",
                            (slug, product.name, product.category, "bundle" in product.name.lower()),
                        )
                        canonical_id = cursor.fetchone()[0]
                        cursor.execute(
                            """insert into product_offers (canonical_product_id, vendor_key, source_id, title, url, image_url, price, currency, availability, warranty, observed_at, run_id, is_call_for_price, is_published)
                               values (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, now(), %s, %s, true)
                               on conflict (vendor_key, source_id) do update set canonical_product_id=excluded.canonical_product_id, title=excluded.title, url=excluded.url, image_url=excluded.image_url, price=excluded.price, availability=excluded.availability, warranty=excluded.warranty, observed_at=excluded.observed_at, run_id=excluded.run_id, is_published=true, updated_at=now()""",
                               (canonical_id, vendor, product.source_id, product.name, product.link, product.image_url, product.current_price, product.currency, product.availability, product.warranty, lease.run_id, product.availability == "call_for_price"),
                        )
                        if product.current_price is not None:
                            cursor.execute("insert into product_price_history (product_offer_id, price, currency, observed_at) select id, %s, %s, now() from product_offers where vendor_key=%s and source_id=%s on conflict do nothing", (product.current_price, product.currency, vendor, product.source_id))
                    cursor.execute("update scraper_runs set status='succeeded', finished_at=now(), records_scraped=%s, records_published=%s where run_id=%s", (len(products), len(products), lease.run_id))
                    cursor.execute("update scraper_vendors set last_success_at=now(), last_status='succeeded', last_error=null, listing_count=%s, updated_at=now() where vendor_key=%s", (len(products), vendor))
                    inserted = len(products)
                elif not complete:
                    cursor.execute("update scraper_runs set status='failed', finished_at=now(), error_message=%s where run_id=%s", ("incomplete scrape", lease.run_id))
                    cursor.execute("update scraper_vendors set last_status='failed', last_error=%s, updated_at=now() where vendor_key=%s", ("incomplete scrape", vendor))
        if superseded:
            raise SupersededRunError("superseded by a newer run")
        if unsafe_snapshot:
            raise UnsafeSnapshotError("listing count dropped below the safe publication threshold")
        return inserted, updated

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
                    (vendor, result.model, "catalog-normalize-v1", result.input_hash or "unavailable", item_count, result.input_tokens, result.output_tokens, result.latency_ms, status),
                )


def repository_for(vendor: str, display_name: str, website_url: str, dry_run: bool) -> ProductRepository:
    if dry_run or not os.getenv("DATABASE_URL"):
        return MemoryProductRepository()
    return NeonProductRepository(os.environ["DATABASE_URL"], display_name, website_url)
