from __future__ import annotations
from typing import Any
from scraper_core.vendor import PaginationSpec, VendorConfig, run_vendor

CONFIG = VendorConfig(
    "buyerspk",
    "BuyersPK",
    "https://www.buyerspk.com",
    {"processors": "https://www.buyerspk.com/collections/intel-and-amd-processor-cpu-price-in-pakistan", "graphics-cards": "https://www.buyerspk.com/collections/graphic-card-pakistan"},
    "fixture.html",
    card_markers=("product-card", "product-item"),
    category_exclude_patterns={"graphics-cards": ("riser", "strimer", "argb cable", "gpu holder"),},
    pagination=PaginationSpec(kind="query", max_pages=25),
)

def run(event: dict[str, Any] | None = None, context: Any | None = None, **kwargs: Any) -> dict[str, Any]:
    return run_vendor(CONFIG, event, context, **kwargs)
