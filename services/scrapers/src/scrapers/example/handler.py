from __future__ import annotations

from typing import Any

from scraper_core.vendor import VendorConfig, run_vendor

CONFIG = VendorConfig("example", "Example vendor", "https://example.invalid", {"processors": "https://example.invalid/products"}, "fixture.html", minimum_products=1)


def run(event: dict[str, Any] | None = None, context: Any | None = None, **kwargs: Any) -> dict[str, Any]:
    return run_vendor(CONFIG, event, context, **kwargs)
