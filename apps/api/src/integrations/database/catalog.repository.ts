import type {
  HomeResponse,
  Product,
  ProductListQuery,
  ProductListResponse,
  ScraperStatus,
  VendorRequestInput,
} from "@dhoondlai/contracts";

export type VendorRequestContext = { dedupeKey?: string };

export class DuplicateVendorRequestError extends Error {
  constructor() {
    super("A request for this vendor was already received recently.");
    this.name = "DuplicateVendorRequestError";
  }
}

export interface CatalogRepository {
  home(): Promise<HomeResponse>;
  list(query: ProductListQuery): Promise<ProductListResponse>;
  detail(slug: string): Promise<Product | null>;
  listVendors(): Promise<ScraperStatus[]>;
  createVendorRequest(input: VendorRequestInput, context?: VendorRequestContext): Promise<{ id: string; receivedAt: string }>;
}
