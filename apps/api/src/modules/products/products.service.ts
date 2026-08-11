import type { Product, ProductListQuery } from "@dhoondlai/contracts";
import type { ProductRepository } from "../../integrations/database/product.repository";

export class ProductsService {
  constructor(private readonly repository: ProductRepository) {}

  list(query: ProductListQuery): Promise<Product[]> {
    return this.repository.list(query);
  }
}
