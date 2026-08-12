from __future__ import annotations
from typing import Any
from scraper_core.vendor import ApiListingSpec, PaginationSpec, VendorConfig, run_vendor

CONFIG = VendorConfig(
    "junaidtech",
    "Junaid Tech",
    "https://junaidtech.pk",
    {
        "processors": "https://www.junaidtech.pk/processors-cpu",
        "graphics-cards": "https://www.junaidtech.pk/graphics-cards-gpu",
        "motherboards": "https://www.junaidtech.pk/motherboards",
        "memory": "https://www.junaidtech.pk/ram-memory",
        "storage": "https://www.junaidtech.pk/storage-devices",
    },
    "fixture.html",
    card_markers=("product-card-2", "product-item"),
    pagination=PaginationSpec(kind="query", query_defaults=(("sort", "1"),), max_pages=25),
    api_listing=ApiListingSpec(
        "https://frontapi.mywebx.pk/api/ProductListing/GetProductListingV2",
        {"processors": "3403009", "graphics-cards": "3403011", "motherboards": "3403012", "memory": "3403013", "storage": "3403018"},
        page_size=15,
        sort_by="2",
        # Current inventories exceed the old 12-page bound for some
        # categories. The API's totalRecords remains the terminal condition;
        # this is only a safety ceiling for a broken endpoint.
        max_pages=40,
        bootstrap_endpoint="https://frontapi.mywebx.pk/api/Web/GetWebInfo",
    ),
)

def run(event: dict[str, Any] | None = None, context: Any | None = None, **kwargs: Any) -> dict[str, Any]:
    return run_vendor(CONFIG, event, context, **kwargs)
