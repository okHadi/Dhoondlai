from __future__ import annotations
from typing import Any
from scraper_core.vendor import PaginationSpec, VendorConfig, run_vendor

CONFIG = VendorConfig(
    "rbtechngames",
    "RBTechNGames",
    "https://rbtechngames.com",
    {
        "processors": "https://rbtechngames.com/product-category/computers/processors/",
        "graphics-cards": "https://rbtechngames.com/product-category/computers/graphics-card/",
        "motherboards": "https://rbtechngames.com/product-category/computers/motherboards/",
        "memory": "https://rbtechngames.com/product-category/computers/rams/",
        "storage": "https://rbtechngames.com/product-category/computers/storage/",
    },
    "fixture.html",
    card_markers=("product-card", "product-item", "product"),
    category_exclude_patterns={"graphics-cards": ("bracket", "holder", "support"),},
    pagination=PaginationSpec(kind="path", max_pages=25, stop_on_404=True),
)

def run(event: dict[str, Any] | None = None, context: Any | None = None, **kwargs: Any) -> dict[str, Any]:
    return run_vendor(CONFIG, event, context, **kwargs)
