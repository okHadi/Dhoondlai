from __future__ import annotations

from html.parser import HTMLParser
from pathlib import Path
from typing import Any

from src.scraper_core.contracts import ScrapedProduct, ScraperResult
from src.scraper_core.http import FixtureHttpClient, UrllibHttpClient
from src.scraper_core.repository import MemoryProductRepository, ProductRepository

VENDOR = "example"
SOURCE_URL = "https://example.invalid/products"


class ProductParser(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.records: list[ScrapedProduct] = []
        self._current: dict[str, str] | None = None
        self._text: list[str] = []

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        values = {key: value or "" for key, value in attrs}
        if tag == "article" and values.get("data-source-id"):
            self._current = values
            self._text = []
        elif self._current is not None and tag == "a":
            self._current["link"] = values.get("data-product-link", "")

    def handle_data(self, data: str) -> None:
        if self._current is not None:
            self._text.append(data.strip())

    def handle_endtag(self, tag: str) -> None:
        if tag != "article" or self._current is None:
            return
        self.records.append(
            ScrapedProduct(
                source_id=self._current["data-source-id"],
                name=" ".join(part for part in self._text if part),
                vendor=VENDOR,
                current_price=float(self._current["data-price"]) if self._current.get("data-price") else None,
                currency=self._current.get("data-currency") or None,
                available=self._current.get("data-available") == "true",
                link=self._current.get("link", ""),
            )
        )
        self._current = None
        self._text = []


def _fixture_html() -> str:
    return Path(__file__).with_name("fixture.html").read_text(encoding="utf-8")


def run(
    event: dict[str, Any] | None = None,
    context: Any | None = None,
    *,
    http_client: Any | None = None,
    repository: ProductRepository | None = None,
) -> dict[str, Any]:
    del context
    payload = event or {}
    dry_run = bool(payload.get("dry_run", False))
    result = ScraperResult(vendor=VENDOR, status="running")
    client = http_client or (
        FixtureHttpClient({SOURCE_URL: _fixture_html()}) if dry_run else UrllibHttpClient()
    )
    target_repository = repository or MemoryProductRepository()

    try:
        parser = ProductParser()
        parser.feed(client.get(SOURCE_URL))
        products = parser.records
        inserted, updated = target_repository.save(products)
        result.status = "succeeded"
        result.items_scraped = len(products)
        result.items_inserted = inserted
        result.items_updated = updated
    except Exception as error:  # Lambda must return an operational result.
        result.status = "failed"
        result.errors.append({"kind": type(error).__name__, "message": str(error)})

    return result.finish()
