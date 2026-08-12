from __future__ import annotations
from typing import Any
from scraper_core.vendor import ApiListingSpec, PaginationSpec, VendorConfig, run_vendor

CONFIG = VendorConfig(
    "connect2aryans",
    "Connect2Aryans",
    "https://connect2aryans.com",
    {
        "processors": "https://connect2aryans.com/processors-price-in-pakistan",
        "graphics-cards": "https://connect2aryans.com/graphics-card-price-in-pakistan",
        "motherboards": "https://connect2aryans.com/motherboard-price-in-pakistan",
        "memory": "https://connect2aryans.com/memory-ram-price-in-pakistan",
        "storage": "https://connect2aryans.com/storage-price-in-pakistan",
    },
    "fixture.html",
    card_markers=("product-card-2", "product-card", "product-item"),
    pagination=PaginationSpec(kind="query", max_pages=25),
    api_listing=ApiListingSpec(
        "https://frontapi.mywebx.pk/api/ProductListing/GetProductListingV2",
        {"processors": "4377987", "graphics-cards": "4377993", "motherboards": "4377990", "memory": "4377997", "storage": "4378000"},
        page_size=12,
        sort_by="7",
        max_pages=40,
        bootstrap_endpoint="https://frontapi.mywebx.pk/api/Web/GetWebInfo",
    ),
)

def run(event: dict[str, Any] | None = None, context: Any | None = None, **kwargs: Any) -> dict[str, Any]:
    return run_vendor(CONFIG, event, context, **kwargs)
