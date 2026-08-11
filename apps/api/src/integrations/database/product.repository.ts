import type { Product, ProductListQuery } from "@dhoondlai/contracts";

export interface ProductRepository {
  list(query: ProductListQuery): Promise<Product[]>;
}
