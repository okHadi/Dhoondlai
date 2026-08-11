import type { Product, ProductListQuery } from "@dhoondlai/contracts";
import type { ProductRepository } from "./product.repository";

const seedProducts: Product[] = [];

export class MemoryProductRepository implements ProductRepository {
  async list(query: ProductListQuery): Promise<Product[]> {
    return seedProducts
      .filter((product) => !query.vendor || product.vendor === query.vendor)
      .filter(
        (product) =>
          !query.q ||
          product.title.toLowerCase().includes(query.q.toLowerCase()),
      )
      .slice(0, query.limit);
  }
}
