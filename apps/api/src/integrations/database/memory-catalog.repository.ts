import type { HomeResponse, Product, ProductListQuery, ProductListResponse, ScraperStatus, VendorRequestInput } from "@dhoondlai/contracts";
import { productConfig } from "@dhoondlai/product-config";
import { DuplicateVendorRequestError, type CatalogRepository, type VendorRequestContext } from "./catalog.repository";

function emptyVendors(): ScraperStatus[] {
  return productConfig.vendors.map((vendor) => ({
    vendor: vendor.key,
    displayName: vendor.displayName,
    websiteUrl: vendor.websiteUrl,
    enabled: false,
    lastStatus: "stale",
    lastAttemptAt: null,
    lastSuccessAt: null,
    staleAfterDays: 7,
    isStale: true,
    listingCount: 0,
  }));
}

export class MemoryCatalogRepository implements CatalogRepository {
  private readonly vendorRequestKeys = new Set<string>();

  async home(): Promise<HomeResponse> {
    return {
      categories: productConfig.categories.map((category) => ({ ...category, count: 0 })),
      latest: [],
      vendors: emptyVendors(),
    };
  }

  async list(query: ProductListQuery): Promise<ProductListResponse> {
    return {
      items: [],
      page: query.page,
      limit: query.limit,
      total: 0,
      totalPages: 0,
      facets: {
        categories: productConfig.categories.map((category) => ({ ...category, count: 0 })),
        vendors: productConfig.vendors.map((vendor) => ({ key: vendor.key, label: vendor.displayName, count: 0 })),
        price: { min: null, max: null },
      },
    };
  }

  async detail(_slug: string): Promise<Product | null> {
    return null;
  }

  async listVendors(): Promise<ScraperStatus[]> {
    return emptyVendors();
  }

  async createVendorRequest(_input: VendorRequestInput, context?: VendorRequestContext): Promise<{ id: string; receivedAt: string }> {
    if (context?.dedupeKey && this.vendorRequestKeys.has(context.dedupeKey)) throw new DuplicateVendorRequestError();
    if (context?.dedupeKey) this.vendorRequestKeys.add(context.dedupeKey);
    return { id: crypto.randomUUID(), receivedAt: new Date().toISOString() };
  }
}
