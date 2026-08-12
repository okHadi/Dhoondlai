import type { HomeResponse, Product, ProductListQuery, ProductListResponse, ScraperStatus } from "@dhoondlai/contracts";
import { productConfig } from "@dhoondlai/product-config";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4100";
const now = new Date().toISOString();

const sample = (product: Omit<Product, "observedAt">): Product => ({ ...product, observedAt: now });

export const fallbackProducts: Product[] = [
  sample({ id: "ryzen-5-7600", slug: "amd-ryzen-5-7600", title: "AMD Ryzen 5 7600", imageUrl: "/products/processor.svg", brand: "AMD", model: "Ryzen 5 7600", category: "processors", description: "AMD Ryzen 5 7600 desktop processor with 6 cores and 12 threads.", specs: { Cores: "6", Threads: "12", "Base clock": "3.8 GHz", Socket: "AM5" }, lowestPrice: 55900, highestPrice: 58900, currency: "PKR", offerCount: 2, offers: [
    { id: "techmatched-r5-7600", vendor: "techmatched", vendorName: "TechMatched", title: "Ryzen 5 7600", url: "https://techmatched.pk/", price: 55900, currency: "PKR", availability: "in_stock", warranty: "1 year", observedAt: now, isFresh: true },
    { id: "walistech-r5-7600", vendor: "walistech", vendorName: "WalisTech", title: "AMD Ryzen 5 7600", url: "https://walistech.pk/", price: 58900, currency: "PKR", availability: "low_stock", warranty: "1 year", observedAt: now, isFresh: true },
  ] }),
  sample({ id: "intel-core-i5-12400f", slug: "intel-core-i5-12400f", title: "Intel Core i5-12400F", imageUrl: "/products/processor.svg", brand: "Intel", model: "Core i5-12400F", category: "processors", description: "Intel Core i5-12400F desktop processor.", specs: { Cores: "6", Threads: "12", Socket: "LGA1700" }, lowestPrice: 32000, highestPrice: 36900, currency: "PKR", offerCount: 2 }),
  sample({ id: "rtx-4060-ti-8gb", slug: "gigabyte-geforce-rtx-4060-ti-8gb", title: "Gigabyte GeForce RTX 4060 Ti 8GB", imageUrl: "/products/gpu.svg", brand: "Gigabyte", model: "GeForce RTX 4060 Ti 8GB", category: "graphics-cards", description: "Gigabyte RTX 4060 Ti 8GB graphics card.", specs: { Memory: "8 GB GDDR6", Interface: "128-bit" }, lowestPrice: 119000, highestPrice: 132500, currency: "PKR", offerCount: 3 }),
  sample({ id: "corsair-vengeance-32gb-ddr5", slug: "corsair-vengeance-32gb-ddr5-6000", title: "Corsair Vengeance 32GB DDR5 6000MHz", imageUrl: "/products/memory.svg", brand: "Corsair", model: "Vengeance 32GB DDR5", category: "memory", description: "Corsair Vengeance 32GB DDR5 desktop memory kit.", specs: { Capacity: "32 GB", Type: "DDR5", Speed: "6000 MHz" }, lowestPrice: 28500, highestPrice: 30500, currency: "PKR", offerCount: 2 }),
];

const fallbackVendors: ScraperStatus[] = [
  ["junaidtech", "Junaid Tech", "succeeded", 101], ["rbtechngames", "RBTechNGames", "succeeded", 28], ["techmatched", "TechMatched", "stale", 0], ["walistech", "WalisTech", "succeeded", 17], ["buyerspk", "BuyersPK", "succeeded", 10], ["connect2aryans", "Connect2Aryans", "succeeded", 101],
].map(([vendor, displayName, status, listingCount]) => ({ vendor: String(vendor), displayName: String(displayName), websiteUrl: productConfig.vendors.find((item) => item.key === vendor)?.websiteUrl, enabled: status !== "stale", lastStatus: status as ScraperStatus["lastStatus"], lastAttemptAt: now, lastSuccessAt: status === "stale" ? new Date(Date.now() - 8 * 86_400_000).toISOString() : now, staleAfterDays: 7, isStale: status === "stale", listingCount: Number(listingCount) }));

const staleFallbackVendors = new Set(fallbackVendors.filter((vendor) => vendor.isStale).map((vendor) => vendor.vendor));
const fallbackVisibleProducts = fallbackProducts.map((product) => {
  const offers = (product.offers ?? []).filter((offer) => !staleFallbackVendors.has(offer.vendor));
  const prices = offers.flatMap((offer) => offer.price === null ? [] : [offer.price]);
  return { ...product, offers, offerCount: offers.length, lowestPrice: prices.length ? Math.min(...prices) : null, highestPrice: prices.length ? Math.max(...prices) : null };
}).filter((product) => product.offerCount > 0);

async function request<T>(path: string, init?: RequestInit): Promise<T | null> {
  try {
    const response = await fetch(`${apiUrl}${path}`, { ...init, ...(process.env.NODE_ENV === "development" ? { cache: "no-store" as const } : { next: { revalidate: 120 } }) });
    if (!response.ok) return null;
    const envelope = (await response.json()) as { data?: T };
    return envelope.data ?? null;
  } catch {
    return null;
  }
}

export async function getHome(): Promise<HomeResponse> {
  return (await request<HomeResponse>("/v1/home")) ?? {
    categories: ["processors", "graphics-cards", "memory", "storage", "motherboards"].map((key) => ({ key, label: key.replace("-", " ").replace(/\b\w/g, (value) => value.toUpperCase()), count: fallbackVisibleProducts.filter((item) => item.category === key).length })),
    latest: fallbackVisibleProducts,
    vendors: fallbackVendors,
  };
}

export async function getProducts(query: ProductListQuery): Promise<ProductListResponse> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value !== undefined && value !== "") params.set(key, String(value));
  const remote = await request<ProductListResponse>(`/v1/catalog/products?${params.toString()}`);
  if (remote) return remote;
  const normalized = query.q?.toLowerCase();
  const all = fallbackVisibleProducts.filter((item) => (!normalized || `${item.title} ${item.brand ?? ""} ${item.model ?? ""}`.toLowerCase().includes(normalized)) && (!query.category || item.category === query.category));
  const start = (query.page - 1) * query.limit;
  return { items: all.slice(start, start + query.limit), page: query.page, limit: query.limit, total: all.length, totalPages: Math.ceil(all.length / query.limit), facets: { categories: [], vendors: [], price: { min: null, max: null } } };
}

export async function getProduct(slug: string): Promise<Product | null> {
  return (await request<Product>(`/v1/catalog/products/${encodeURIComponent(slug)}`)) ?? fallbackVisibleProducts.find((item) => item.slug === slug) ?? null;
}
