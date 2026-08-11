from __future__ import annotations

from .contracts import ScrapedProduct


class ProductRepository:
    def save(self, products: list[ScrapedProduct]) -> tuple[int, int]:
        raise NotImplementedError


class MemoryProductRepository(ProductRepository):
    def __init__(self) -> None:
        self.items: dict[str, ScrapedProduct] = {}

    def save(self, products: list[ScrapedProduct]) -> tuple[int, int]:
        inserted = 0
        updated = 0
        for product in products:
            if product.source_id in self.items:
                updated += 1
            else:
                inserted += 1
            self.items[product.source_id] = product
        return inserted, updated
