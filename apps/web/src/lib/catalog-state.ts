import type { Availability, ProductListQuery } from "@dhoondlai/contracts";

export type CatalogView = "list" | "grid";
export type CatalogSearchParams = Record<string, string | string[] | undefined>;

export function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function nonNegativeInteger(value: string | undefined) {
  if (!value) return undefined;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : undefined;
}

export function parseCatalogState(params: CatalogSearchParams, category?: string): { query: ProductListQuery; view: CatalogView } {
  const sortParam = firstParam(params.sort);
  const availabilityParam = firstParam(params.availability);
  const pageParam = Number(firstParam(params.page) ?? "1");
  let minPrice = nonNegativeInteger(firstParam(params.minPrice));
  let maxPrice = nonNegativeInteger(firstParam(params.maxPrice));
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
    [minPrice, maxPrice] = [maxPrice, minPrice];
  }

  const availabilityValues: Availability[] = ["in_stock", "low_stock", "out_of_stock", "backorder", "call_for_price", "unknown"];
  return {
    query: {
      q: firstParam(params.q)?.trim().slice(0, 120) || undefined,
      category: category ?? (firstParam(params.category)?.trim().slice(0, 80) || undefined),
      vendor: firstParam(params.vendor)?.trim().slice(0, 80) || undefined,
      availability: availabilityValues.includes(availabilityParam as Availability) ? availabilityParam as Availability : undefined,
      minPrice,
      maxPrice,
      sort: sortParam === "lowest_price" || sortParam === "newest" ? sortParam : "best_value",
      page: Number.isInteger(pageParam) && pageParam > 0 ? pageParam : 1,
      limit: 24,
    },
    view: firstParam(params.view) === "grid" ? "grid" : "list",
  };
}

export function catalogHref(pathname: string, query: ProductListQuery, view: CatalogView, changes: Record<string, string | number | undefined>) {
  const params = new URLSearchParams();
  const values: Record<string, string | number | undefined> = {
    q: query.q,
    category: pathname.startsWith("/categories/") ? undefined : query.category,
    vendor: query.vendor,
    availability: query.availability,
    minPrice: query.minPrice,
    maxPrice: query.maxPrice,
    sort: query.sort === "best_value" ? undefined : query.sort,
    view: view === "list" ? undefined : view,
    ...changes,
  };
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== "" && !(key === "page" && value === 1)) params.set(key, String(value));
  }
  const search = params.toString();
  return search ? `${pathname}?${search}` : pathname;
}
