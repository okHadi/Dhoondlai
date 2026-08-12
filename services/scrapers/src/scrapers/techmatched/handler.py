from __future__ import annotations
from typing import Any
from scraper_core.vendor import PaginationSpec, VendorConfig, run_vendor

CONFIG = VendorConfig(
    "techmatched",
    "TechMatched",
    "https://techmatched.pk",
    {
        "processors": "https://techmatched.pk/product-category/processors/",
        "graphics-cards": "https://techmatched.pk/product-category/graphics-card-in-pakistan/",
        "motherboards": "https://techmatched.pk/product-category/motherboards/",
        "memory": "https://techmatched.pk/product-category/rams/",
        "storage": "https://techmatched.pk/product-category/storage-in-pakistan/",
    },
    "fixture.html",
    card_markers=("product-card", "product-item", "product"),
    title_prefixes=("Buy ",),
    pagination=PaginationSpec(kind="path", max_pages=25, stop_on_404=True),
)

def run(event: dict[str, Any] | None = None, context: Any | None = None, **kwargs: Any) -> dict[str, Any]:
    return run_vendor(CONFIG, event, context, **kwargs)
