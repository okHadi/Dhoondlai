from __future__ import annotations
from typing import Any
from scraper_core.vendor import PaginationSpec, VendorConfig, run_vendor

CONFIG = VendorConfig(
    "walistech",
    "WalisTech",
    "https://walistech.pk",
    {
        "processors": "https://walistech.pk/processors",
        "graphics-cards": "https://walistech.pk/new-graphics-cards",
        "motherboards": "https://walistech.pk/motherboards",
        "memory": "https://walistech.pk/rams",
    },
    "fixture.html",
    # The page emits an empty visual `.product` placeholder followed by the
    # real values inside each `.item` template. Parse the item wrapper so the
    # hidden-but-authoritative product fields stay in the same record.
    card_markers=("item", "product-item"),
    pagination=PaginationSpec(kind="query", query_defaults=(("sort", "0"),), max_pages=25),
)

def run(event: dict[str, Any] | None = None, context: Any | None = None, **kwargs: Any) -> dict[str, Any]:
    return run_vendor(CONFIG, event, context, **kwargs)
