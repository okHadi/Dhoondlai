import type {
  HomeResponse,
  Product,
  ProductListQuery,
  ProductListResponse,
  ScraperStatus,
  VendorRequestInput,
} from "@dhoondlai/contracts";
import { productConfig } from "@dhoondlai/product-config";
import { DuplicateVendorRequestError, type CatalogRepository, type VendorRequestContext } from "./catalog.repository";

const now = new Date().toISOString();
const sampleImage = (title: string) => {
  const value = title.toLowerCase();
  const id = value.includes("4070") ? "photo-1727176763561-7eeb4bb193ab"
    : value.includes("7800") ? "photo-1741392078752-814756273419"
      : value.includes("14600") || value.includes("12400") ? "photo-1782443705463-b39530f72cd7"
        : value.includes("14700") || value.includes("ryzen") ? "photo-1629725413198-8cbebe94f3a2"
          : value.includes("ddr5") || value.includes("memory") ? "photo-1730578726140-20de7fed3943"
            : value.includes("nvme") || value.includes("ssd") ? "photo-1760623227551-2eae8f9cb675"
              : value.includes("psu") || value.includes("850w") ? "photo-1775700676090-bef21bacd6cb"
                : "photo-1727176763561-7eeb4bb193ab";
  return `https://images.unsplash.com/${id}?auto=format&fit=crop&w=1080&q=80`;
};
const offer = (vendor: string, vendorName: string, title: string, price: number | null, availability: "in_stock" | "low_stock" | "out_of_stock" | "call_for_price", url: string) => ({
  id: `${vendor}-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
  vendor,
  vendorName,
  title,
  url,
  imageUrl: sampleImage(title),
  price,
  currency: "PKR",
  availability,
  warranty: "1 year",
  observedAt: now,
  isFresh: true,
});

const visualProduct = (data: { id: string; slug: string; title: string; imageUrl: string; category: string; model: string; description: string; specs: Record<string, string>; offers: ReturnType<typeof offer>[] }): Product => {
  const prices = data.offers.flatMap((item) => item.price === null ? [] : [item.price]);
  return { ...data, brand: null, lowestPrice: prices.length ? Math.min(...prices) : null, highestPrice: prices.length ? Math.max(...prices) : null, currency: "PKR", offerCount: data.offers.length, observedAt: now };
};

const seedProducts: Product[] = [
  visualProduct({ id: "rtx-4070-super", slug: "geforce-rtx-4070-super", title: "GeForce RTX 4070 SUPER", imageUrl: "/products/gpu.svg", category: "graphics-cards", model: "RTX 4070 SUPER", description: "GeForce RTX 4070 SUPER graphics card with 12GB GDDR6X memory.", specs: { GPU: "RTX 4070 SUPER", VRAM: "12 GB GDDR6X", "Memory bus": "192-bit", "Boost clock": "2,475 MHz", TDP: "220 W", Interface: "PCIe 4.0 x16" }, offers: [offer("rbtechngames", "RBTechNGames", "GeForce RTX 4070 SUPER", 189999, "in_stock", "https://rbtechngames.com/"), offer("junaidtech", "Junaid Tech", "RTX 4070 SUPER", 197500, "in_stock", "https://junaidtech.pk/"), offer("walistech", "WalisTech", "RTX 4070 SUPER", 205000, "in_stock", "https://walistech.pk/")] }),
  visualProduct({ id: "rx-7800-xt", slug: "radeon-rx-7800-xt", title: "Radeon RX 7800 XT", imageUrl: "/products/gpu.svg", category: "graphics-cards", model: "RX 7800 XT", description: "Radeon RX 7800 XT graphics card with 16GB GDDR6 memory.", specs: { GPU: "RX 7800 XT", VRAM: "16 GB GDDR6", "Memory bus": "256-bit", TDP: "263 W" }, offers: [offer("rbtechngames", "RBTechNGames", "Radeon RX 7800 XT", 164500, "in_stock", "https://rbtechngames.com/"), offer("junaidtech", "Junaid Tech", "RX 7800 XT", 178000, "in_stock", "https://junaidtech.pk/")] }),
  visualProduct({ id: "core-i5-14600k", slug: "intel-core-i5-14600k", title: "Core i5-14600K", imageUrl: "/products/processor.svg", category: "processors", model: "Core i5-14600K", description: "Intel Core i5-14600K desktop processor with hybrid performance cores.", specs: { Cores: "6P + 8E", Threads: "20", Socket: "LGA1700" }, offers: [offer("junaidtech", "Junaid Tech", "Core i5-14600K", 74900, "in_stock", "https://junaidtech.pk/"), offer("walistech", "WalisTech", "Core i5-14600K", 81500, "in_stock", "https://walistech.pk/")] }),
    visualProduct({ id: "ryzen-7-7800x3d", slug: "amd-ryzen-7-7800x3d", title: "Ryzen 7 7800X3D", imageUrl: "/products/processor.svg", category: "processors", model: "Ryzen 7 7800X3D", description: "AMD Ryzen 7 7800X3D gaming processor with 3D V-Cache.", specs: { Cores: "8", Threads: "16", Socket: "AM5" }, offers: [offer("techmatched", "TechMatched", "Ryzen 7 7800X3D", 136900, "in_stock", "https://techmatched.pk/")] }),
  visualProduct({ id: "ddr5-32gb-6000", slug: "32gb-ddr5-6000", title: "32GB DDR5 6000", imageUrl: "/products/memory.svg", category: "memory", model: "32GB DDR5 6000", description: "32GB DDR5 desktop memory kit rated for 6000MHz.", specs: { Capacity: "32 GB", Configuration: "2 × 16GB", Speed: "6000 MHz" }, offers: [offer("walistech", "WalisTech", "32GB DDR5 6000", 27400, "in_stock", "https://walistech.pk/"), offer("junaidtech", "Junaid Tech", "32GB DDR5 6000", 30900, "in_stock", "https://junaidtech.pk/")] }),
  visualProduct({ id: "nvme-2tb-gen4", slug: "2tb-nvme-ssd-gen4", title: "2TB NVMe SSD Gen4", imageUrl: "/products/storage.svg", category: "storage", model: "2TB NVMe SSD Gen4", description: "2TB PCIe Gen4 NVMe solid state drive.", specs: { Capacity: "2 TB", Interface: "PCIe 4.0", Read: "7,000 MB/s" }, offers: [offer("rbtechngames", "RBTechNGames", "2TB NVMe SSD Gen4", 31900, "in_stock", "https://rbtechngames.com/"), offer("walistech", "WalisTech", "2TB NVMe SSD Gen4", 36800, "in_stock", "https://walistech.pk/")] }),
  visualProduct({ id: "core-i7-14700k", slug: "intel-core-i7-14700k", title: "Core i7-14700K", imageUrl: "/products/processor.svg", category: "processors", model: "Core i7-14700K", description: "Intel Core i7-14700K desktop processor.", specs: { Cores: "8P + 12E", Threads: "28", Socket: "LGA1700" }, offers: [offer("junaidtech", "Junaid Tech", "Core i7-14700K", 138900, "in_stock", "https://junaidtech.pk/"), offer("walistech", "WalisTech", "Core i7-14700K", 149000, "out_of_stock", "https://walistech.pk/")] }),
  visualProduct({ id: "850w-gold-psu", slug: "850w-gold-psu", title: "850W Gold PSU", imageUrl: "/products/psu.svg", category: "power-supplies", model: "850W Gold", description: "850W 80 Plus Gold power supply for PC builds.", specs: { Rating: "80+ Gold", Output: "850 W", Modular: "Fully modular" }, offers: [offer("rbtechngames", "RBTechNGames", "850W Gold PSU", 24800, "in_stock", "https://rbtechngames.com/"), offer("walistech", "WalisTech", "850W Gold PSU", 29500, "in_stock", "https://walistech.pk/")] }),
  {
    id: "ryzen-5-7600",
    slug: "amd-ryzen-5-7600",
    title: "AMD Ryzen 5 7600",
    imageUrl: "/products/processor.svg",
    brand: "AMD",
    model: "Ryzen 5 7600",
    category: "processors",
    description: "AMD Ryzen 5 7600 desktop processor with 6 cores and 12 threads.",
    specs: { Cores: "6", Threads: "12", "Base clock": "3.8 GHz", Socket: "AM5" },
    lowestPrice: 54500,
    highestPrice: 58900,
    currency: "PKR",
    offerCount: 3,
    observedAt: now,
    offers: [
      offer("techmatched", "TechMatched", "Ryzen 5 7600", 55900, "in_stock", "https://techmatched.pk/"),
      offer("walistech", "WalisTech", "AMD Ryzen 5 7600", 58900, "low_stock", "https://walistech.pk/"),
    ],
  },
  {
    id: "intel-core-i5-12400f",
    slug: "intel-core-i5-12400f",
    title: "Intel Core i5-12400F",
    imageUrl: "/products/processor.svg",
    brand: "Intel",
    model: "Core i5-12400F",
    category: "processors",
    description: "Intel Core i5-12400F desktop processor for affordable gaming builds.",
    specs: { Cores: "6", Threads: "12", "Base clock": "2.5 GHz", Socket: "LGA1700" },
    lowestPrice: 32000,
    highestPrice: 36900,
    currency: "PKR",
    offerCount: 2,
    observedAt: now,
    offers: [
      offer("junaidtech", "Junaid Tech", "Intel Core i5 12400F", 32000, "in_stock", "https://junaidtech.pk/"),
      offer("buyerspk", "BuyersPK", "Intel Core i5-12400F", 36900, "in_stock", "https://buyerspk.com/"),
    ],
  },
  {
    id: "rtx-4060-ti-8gb",
    slug: "gigabyte-geforce-rtx-4060-ti-8gb",
    title: "Gigabyte GeForce RTX 4060 Ti 8GB",
    imageUrl: "/products/gpu.svg",
    brand: "Gigabyte",
    model: "GeForce RTX 4060 Ti 8GB",
    category: "graphics-cards",
    description: "Gigabyte RTX 4060 Ti 8GB graphics card for 1080p and 1440p gaming.",
    specs: { Memory: "8 GB GDDR6", Interface: "128-bit", Outputs: "3x DisplayPort, 1x HDMI", Warranty: "1 year" },
    lowestPrice: 119000,
    highestPrice: 132500,
    currency: "PKR",
    offerCount: 2,
    observedAt: now,
    offers: [
      offer("rbtechngames", "RBTechNGames", "ZOTAC GAMING GeForce RTX 4060 Ti 8GB Twin Edge", 119000, "in_stock", "https://rbtechngames.com/shop-2/computers/graphics-card/zotac-gaming-geforce-rtx-4060-ti-8gb-twin-edge/"),
      offer("connect2aryans", "Connect2Aryans", "MSI GeForce RTX 4060 Ti GAMING X 8G", 132500, "call_for_price", "https://www.connect2aryans.com/msi-geforce-rtx-4060-ti-gaming-x-8g-graphics-card-price-in-pakistan"),
    ],
  },
  {
    id: "corsair-vengeance-32gb-ddr5",
    slug: "corsair-vengeance-32gb-ddr5-6000",
    title: "Corsair Vengeance 32GB DDR5 6000MHz",
    imageUrl: "/products/memory.svg",
    brand: "Corsair",
    model: "Vengeance 32GB DDR5",
    category: "memory",
    description: "Corsair Vengeance 32GB DDR5 desktop memory kit.",
    specs: { Capacity: "32 GB", Type: "DDR5", Speed: "6000 MHz", Configuration: "2 x 16 GB" },
    lowestPrice: 28500,
    highestPrice: 30500,
    currency: "PKR",
    offerCount: 2,
    observedAt: now,
    offers: [
      offer("walistech", "WalisTech", "Corsair Vengeance 32GB DDR5", 28500, "in_stock", "https://walistech.pk/"),
      offer("techmatched", "TechMatched", "Corsair Vengeance 6000MHz", 30500, "out_of_stock", "https://techmatched.pk/"),
    ],
  },
];

const seedStatuses: ScraperStatus[] = productConfig.vendors.map((vendor, index) => ({
  vendor: vendor.key,
  displayName: vendor.displayName,
  websiteUrl: vendor.websiteUrl,
  enabled: !["techmatched"].includes(vendor.key),
  lastStatus: ["techmatched"].includes(vendor.key) ? "stale" : "succeeded",
  lastAttemptAt: now,
  lastSuccessAt: ["techmatched"].includes(vendor.key) ? new Date(Date.now() - 8 * 86_400_000).toISOString() : now,
  staleAfterDays: 7,
  isStale: ["techmatched"].includes(vendor.key),
  listingCount: ["techmatched"].includes(vendor.key) ? 0 : 40 + index * 13,
}));

const staleVendors = new Set(seedStatuses.filter((vendor) => vendor.isStale).map((vendor) => vendor.vendor));

function visibleProduct(product: Product): Product {
  const offers = (product.offers ?? []).filter((item) => !staleVendors.has(item.vendor));
  const prices = offers.flatMap((item) => item.price === null ? [] : [item.price]);
  const availability = offers.some((item) => item.availability === "in_stock") ? "in_stock"
    : offers.some((item) => item.availability === "low_stock") ? "low_stock"
      : offers.some((item) => item.availability === "backorder") ? "backorder"
        : offers.some((item) => item.availability === "out_of_stock") ? "out_of_stock"
          : offers.some((item) => item.availability === "call_for_price") ? "call_for_price" : "unknown";
  return {
    ...product,
    offers,
    offerCount: offers.length,
    lowestPrice: prices.length ? Math.min(...prices) : null,
    highestPrice: prices.length ? Math.max(...prices) : null,
    availability,
  };
}

export class MemoryCatalogRepository implements CatalogRepository {
  private readonly vendorRequestKeys = new Set<string>();
  async home(): Promise<HomeResponse> {
    return {
      categories: productConfig.categories.map((category) => ({
        ...category,
        count: seedProducts.map(visibleProduct).filter((item) => item.category === category.key && item.offerCount > 0).length,
      })),
      latest: seedProducts.map(visibleProduct).filter((item) => item.offerCount > 0).slice(0, 5),
      vendors: seedStatuses,
    };
  }

  async list(query: ProductListQuery): Promise<ProductListResponse> {
    const normalized = query.q?.toLowerCase();
    const filtered = seedProducts.map(visibleProduct).filter((product) => product.offerCount > 0)
      .filter((product) => !normalized || `${product.title} ${product.brand ?? ""} ${product.model ?? ""}`.toLowerCase().includes(normalized))
      .filter((product) => !query.category || product.category === query.category)
      .filter((product) => !query.vendor || product.offers?.some((item) => item.vendor === query.vendor))
      .filter((product) => query.minPrice === undefined || (product.lowestPrice ?? Number.POSITIVE_INFINITY) >= query.minPrice)
      .filter((product) => query.maxPrice === undefined || (product.lowestPrice ?? 0) <= query.maxPrice)
      .filter((product) => !query.availability || product.offers?.some((item) => item.availability === query.availability));
    const sorted = [...filtered].sort((a, b) => query.sort === "newest" ? b.observedAt.localeCompare(a.observedAt) : (a.lowestPrice ?? Number.MAX_SAFE_INTEGER) - (b.lowestPrice ?? Number.MAX_SAFE_INTEGER));
    const start = (query.page - 1) * query.limit;
    const items = sorted.slice(start, start + query.limit);
    return {
      items,
      page: query.page,
      limit: query.limit,
      total: sorted.length,
      totalPages: Math.ceil(sorted.length / query.limit),
      facets: {
        categories: productConfig.categories.map((category) => ({ key: category.key, label: category.label, count: seedProducts.map(visibleProduct).filter((item) => item.category === category.key && item.offerCount > 0).length })),
        vendors: seedStatuses.map((vendor) => ({ key: vendor.vendor, label: vendor.displayName, count: seedProducts.map(visibleProduct).filter((product) => product.offers?.some((offerItem) => offerItem.vendor === vendor.vendor)).length })),
        price: { min: sorted.reduce<number | null>((value, item) => value === null ? item.lowestPrice : Math.min(value, item.lowestPrice ?? value), null), max: sorted.reduce<number | null>((value, item) => value === null ? item.highestPrice : Math.max(value, item.highestPrice ?? value), null) },
      },
    };
  }

  async detail(slug: string): Promise<Product | null> {
    const product = seedProducts.find((item) => item.slug === slug);
    return product ? visibleProduct(product) : null;
  }

  async listVendors(): Promise<ScraperStatus[]> {
    return seedStatuses;
  }

  async createVendorRequest(_input: VendorRequestInput, context?: VendorRequestContext): Promise<{ id: string; receivedAt: string }> {
    if (context?.dedupeKey && this.vendorRequestKeys.has(context.dedupeKey)) throw new DuplicateVendorRequestError();
    if (context?.dedupeKey) this.vendorRequestKeys.add(context.dedupeKey);
    return { id: crypto.randomUUID(), receivedAt: new Date().toISOString() };
  }
}
