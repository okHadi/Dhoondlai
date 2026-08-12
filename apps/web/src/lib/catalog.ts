import type { HomeResponse, Product, ProductListQuery, ProductListResponse } from "@dhoondlai/contracts";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4201";

async function request<T>(path: string, allowNotFound = false): Promise<T | null> {
  const response = await fetch(`${apiUrl}${path}`, process.env.NODE_ENV === "development" ? { cache: "no-store" } : { next: { revalidate: 120 } });
  if (allowNotFound && response.status === 404) return null;
  if (!response.ok) throw new Error(`Catalog API request failed with status ${response.status}`);
  const envelope = (await response.json()) as { data?: T };
  if (envelope.data === undefined) throw new Error("Catalog API response did not contain data");
  return envelope.data;
}

export async function getHome(): Promise<HomeResponse> {
  const data = await request<HomeResponse>("/v1/home");
  if (!data) throw new Error("Catalog API returned no home data");
  return data;
}

export async function getProducts(query: ProductListQuery): Promise<ProductListResponse> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value !== undefined && value !== "") params.set(key, String(value));
  const data = await request<ProductListResponse>(`/v1/catalog/products?${params.toString()}`);
  if (!data) throw new Error("Catalog API returned no product list");
  return data;
}

export async function getProduct(slug: string): Promise<Product | null> {
  return request<Product>(`/v1/catalog/products/${encodeURIComponent(slug)}`, true);
}
