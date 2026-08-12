import { neon } from "@neondatabase/serverless";
import type {
  HomeResponse,
  Product,
  ProductListQuery,
  ProductListResponse,
  ScraperStatus,
  VendorRequestInput,
} from "@dhoondlai/contracts";
import {
  DuplicateVendorRequestError,
  type CatalogRepository,
  type VendorRequestContext,
} from "./catalog.repository";

type ProductRow = {
  id: string;
  slug: string;
  title: string;
  brand: string | null;
  model: string | null;
  category: string;
  description: string | null;
  specs: Record<string, string>;
  lowest_price: number | string | null;
  highest_price: number | string | null;
  currency: string;
  offer_count: number;
  availability?: string;
  image_url?: string | null;
  observed_at: string;
};

type OfferRow = {
  id: string;
  vendor: string;
  vendorName: string;
  title: string;
  url: string;
  imageUrl?: string | null;
  price: number | string | null;
  currency: string;
  availability: string;
  condition: string;
  warranty: string | null;
  observedAt: string | Date;
};

function mapProduct(row: ProductRow): Product {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    brand: row.brand,
    model: row.model,
    category: row.category,
    description: row.description,
    specs: row.specs ?? {},
    lowestPrice: row.lowest_price === null ? null : Number(row.lowest_price),
    highestPrice: row.highest_price === null ? null : Number(row.highest_price),
    currency: row.currency.trim(),
    offerCount: Number(row.offer_count),
    imageUrl: row.image_url ?? undefined,
    availability: row.availability as Product["availability"],
    observedAt: new Date(row.observed_at).toISOString(),
  };
}

export class NeonCatalogRepository implements CatalogRepository {
  constructor(private readonly databaseUrl: string) {}
  private sql() {
    return neon(this.databaseUrl);
  }

  async home(): Promise<HomeResponse> {
    const sql = this.sql();
    const [categories, latest, vendors] = await Promise.all([
      sql`select category as key, initcap(replace(category, '-', ' ')) as label, count(*)::int as count from public_product_catalog group by category order by category`,
      sql`select id, slug, title, brand, model, category, description, specs, lowest_price, highest_price, currency, offer_count, availability, image_url, observed_at from public_product_catalog order by observed_at desc limit 8`,
      sql`select vendor_key, display_name, website_url, enabled, last_status, last_failure_kind, publication_blocked, last_attempt_at, last_success_at, stale_after_days, listing_count from scraper_vendors order by display_name`,
    ]);
    return {
      categories: categories as HomeResponse["categories"],
      latest: (latest as ProductRow[]).map(mapProduct),
      vendors: (vendors as Array<Record<string, unknown>>).map((row) =>
        this.mapStatus(row),
      ),
    };
  }

  async list(query: ProductListQuery): Promise<ProductListResponse> {
    const sql = this.sql();
    const offset = (query.page - 1) * query.limit;
    const rows = (await sql`
      select id, slug, title, brand, model, category, description, specs, lowest_price, highest_price, currency, offer_count, availability, image_url, observed_at
      from public_product_catalog
      where (${query.q ?? null}::text is null or title ilike ${query.q ? `%${query.q}%` : null}::text or brand ilike ${query.q ? `%${query.q}%` : null}::text or model ilike ${query.q ? `%${query.q}%` : null}::text)
        and (${query.category ?? null}::text is null or category = ${query.category ?? null}::text)
        and (${query.vendor ?? null}::text is null or exists (select 1 from public_products vendor_offer where vendor_offer.canonical_product_id = public_product_catalog.id and vendor_offer.vendor = ${query.vendor ?? null}::text))
        and (${query.availability ?? null}::text is null or availability = ${query.availability ?? null}::text)
        and (${query.minPrice ?? null}::numeric is null or lowest_price >= ${query.minPrice ?? null}::numeric)
        and (${query.maxPrice ?? null}::numeric is null or lowest_price <= ${query.maxPrice ?? null}::numeric)
      order by ${
        query.sort === "newest"
          ? sql`observed_at desc, slug asc`
          : query.sort === "lowest_price"
            ? sql`lowest_price asc nulls last, observed_at desc, slug asc`
            : sql`case availability when 'in_stock' then 0 when 'low_stock' then 1 when 'backorder' then 2 when 'out_of_stock' then 3 else 4 end asc, offer_count desc, lowest_price asc nulls last, observed_at desc, slug asc`
      }
      limit ${query.limit} offset ${offset}
    `) as ProductRow[];
    const countRows = (await sql`select count(*)::int as total
      from public_product_catalog
      where (${query.q ?? null}::text is null or title ilike ${query.q ? `%${query.q}%` : null}::text or brand ilike ${query.q ? `%${query.q}%` : null}::text or model ilike ${query.q ? `%${query.q}%` : null}::text)
        and (${query.category ?? null}::text is null or category = ${query.category ?? null}::text)
        and (${query.vendor ?? null}::text is null or exists (select 1 from public_products vendor_offer where vendor_offer.canonical_product_id = public_product_catalog.id and vendor_offer.vendor = ${query.vendor ?? null}::text))
        and (${query.availability ?? null}::text is null or availability = ${query.availability ?? null}::text)
        and (${query.minPrice ?? null}::numeric is null or lowest_price >= ${query.minPrice ?? null}::numeric)
        and (${query.maxPrice ?? null}::numeric is null or lowest_price <= ${query.maxPrice ?? null}::numeric)`) as Array<{
      total: number;
    }>;
    const total = Number(countRows[0]?.total ?? rows.length);
    const [categoryRowsRaw, vendorRowsRaw, priceRowsRaw] = await Promise.all([
      sql`select category as key, initcap(replace(category, '-', ' ')) as label, count(*)::int as count
        from public_product_catalog
        where (${query.q ?? null}::text is null or title ilike ${query.q ? `%${query.q}%` : null}::text or brand ilike ${query.q ? `%${query.q}%` : null}::text or model ilike ${query.q ? `%${query.q}%` : null}::text)
          and (${query.vendor ?? null}::text is null or exists (select 1 from public_products vendor_offer where vendor_offer.canonical_product_id = public_product_catalog.id and vendor_offer.vendor = ${query.vendor ?? null}::text))
          and (${query.availability ?? null}::text is null or availability = ${query.availability ?? null}::text)
          and (${query.minPrice ?? null}::numeric is null or lowest_price >= ${query.minPrice ?? null}::numeric)
          and (${query.maxPrice ?? null}::numeric is null or lowest_price <= ${query.maxPrice ?? null}::numeric)
        group by category order by category`,
      sql`select o.vendor as key, v.display_name as label, count(distinct o.canonical_product_id)::int as count
        from public_products o
        join scraper_vendors v on v.vendor_key = o.vendor
        join public_product_catalog c on c.id = o.canonical_product_id
        where (${query.q ?? null}::text is null or c.title ilike ${query.q ? `%${query.q}%` : null}::text or c.brand ilike ${query.q ? `%${query.q}%` : null}::text or c.model ilike ${query.q ? `%${query.q}%` : null}::text)
          and (${query.category ?? null}::text is null or c.category = ${query.category ?? null}::text)
          and (${query.availability ?? null}::text is null or c.availability = ${query.availability ?? null}::text)
          and (${query.minPrice ?? null}::numeric is null or c.lowest_price >= ${query.minPrice ?? null}::numeric)
          and (${query.maxPrice ?? null}::numeric is null or c.lowest_price <= ${query.maxPrice ?? null}::numeric)
        group by o.vendor, v.display_name order by v.display_name`,
      sql`select min(lowest_price) as min, max(highest_price) as max
        from public_product_catalog
        where (${query.q ?? null}::text is null or title ilike ${query.q ? `%${query.q}%` : null}::text or brand ilike ${query.q ? `%${query.q}%` : null}::text or model ilike ${query.q ? `%${query.q}%` : null}::text)
          and (${query.category ?? null}::text is null or category = ${query.category ?? null}::text)
          and (${query.vendor ?? null}::text is null or exists (select 1 from public_products vendor_offer where vendor_offer.canonical_product_id = public_product_catalog.id and vendor_offer.vendor = ${query.vendor ?? null}::text))
          and (${query.availability ?? null}::text is null or availability = ${query.availability ?? null}::text)`,
    ]);
    const categoryRows = categoryRowsRaw as unknown as Array<{
      key: string;
      label: string;
      count: number;
    }>;
    const vendorRows = vendorRowsRaw as unknown as Array<{
      key: string;
      label: string;
      count: number;
    }>;
    const priceRows = priceRowsRaw as unknown as Array<{
      min: number | string | null;
      max: number | string | null;
    }>;
    const price = priceRows[0] ?? { min: null, max: null };
    return {
      items: rows.map(mapProduct),
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
      facets: {
        categories: categoryRows,
        vendors: vendorRows,
        price: {
          min: price.min === null ? null : Number(price.min),
          max: price.max === null ? null : Number(price.max),
        },
      },
    };
  }

  async detail(slug: string): Promise<Product | null> {
    const sql = this.sql();
    const rows =
      (await sql`select id, slug, title, brand, model, category, description, specs, lowest_price, highest_price, currency, offer_count, availability, image_url, observed_at from public_product_catalog where slug = ${slug} limit 1`) as ProductRow[];
    const product = rows[0] ? mapProduct(rows[0]) : null;
    if (!product) return null;
    const [offersRaw, trendRowsRaw] = await Promise.all([
      sql`select o.id, o.vendor as vendor, v.display_name as "vendorName", o.title, o.url, o.image_url as "imageUrl", o.price, o.currency, o.availability, o.offer_condition as condition, o.warranty, o.observed_at as "observedAt", true as "isFresh" from public_products o join scraper_vendors v on v.vendor_key = o.vendor where o.canonical_product_id = ${product.id} order by o.price nulls last`,
      sql`select min(h.price) filter (where h.price is not null) as low, max(h.price) filter (where h.price is not null) as high from product_price_history h join public_products o on o.id = h.product_offer_id where o.canonical_product_id = ${product.id} and o.offer_condition in ('new', 'unknown') and h.observed_at >= now() - interval '30 days'`,
    ]);
    const offers = (offersRaw as unknown as OfferRow[]).map((offer) => ({
      ...offer,
      price: offer.price === null ? null : Number(offer.price),
      currency: offer.currency.trim(),
      availability: offer.availability as NonNullable<
        Product["offers"]
      >[number]["availability"],
      condition: offer.condition as NonNullable<
        Product["offers"]
      >[number]["condition"],
      imageUrl: offer.imageUrl ?? undefined,
      observedAt: new Date(offer.observedAt).toISOString(),
      isFresh: true,
    }));
    const trendRows = trendRowsRaw as unknown as Array<{
      low: number | string | null;
      high: number | string | null;
    }>;
    const trend = trendRows[0] ?? { low: null, high: null };
    return {
      ...product,
      priceTrend: {
        days: 30,
        low: trend.low === null ? null : Number(trend.low),
        high: trend.high === null ? null : Number(trend.high),
      },
      offers,
    };
  }

  async listVendors(): Promise<ScraperStatus[]> {
    const rows =
      (await this.sql()`select vendor_key, display_name, website_url, enabled, last_status, last_failure_kind, publication_blocked, last_attempt_at, last_success_at, stale_after_days, listing_count from scraper_vendors order by display_name`) as Array<
        Record<string, unknown>
      >;
    return rows.map((row) => this.mapStatus(row));
  }

  async createVendorRequest(
    input: VendorRequestInput,
    context?: VendorRequestContext,
  ): Promise<{ id: string; receivedAt: string }> {
    const sql = this.sql();
    try {
      const rows =
        (await sql`insert into vendor_requests (vendor_name, website_url, city, contact_email, notes, dedupe_key) values (${input.vendorName}, ${input.websiteUrl}, ${input.city}, ${input.contactEmail || null}, ${input.notes || null}, ${context?.dedupeKey ?? null}) returning id, created_at`) as Array<{
          id: string;
          created_at: string;
        }>;
      return {
        id: String(rows[0]?.id),
        receivedAt: new Date(rows[0]?.created_at ?? Date.now()).toISOString(),
      };
    } catch (error) {
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "23505"
      )
        throw new DuplicateVendorRequestError();
      throw error;
    }
  }

  private mapStatus(row: Record<string, unknown>): ScraperStatus {
    const lastSuccessAt = row.last_success_at
      ? String(row.last_success_at)
      : null;
    const staleAfterDays = Number(row.stale_after_days ?? 7);
    const isStale =
      !lastSuccessAt ||
      Date.now() - new Date(lastSuccessAt).getTime() >
        staleAfterDays * 86_400_000;
    const borked =
      row.last_failure_kind === "empty_parser" &&
      Boolean(row.publication_blocked);
    const rawStatus = String(row.last_status ?? "never_run");
    const lastStatus = borked
      ? "borked"
      : isStale || rawStatus === "never_run"
        ? "stale"
        : rawStatus;
    return {
      vendor: String(row.vendor_key),
      displayName: String(row.display_name),
      websiteUrl: row.website_url ? String(row.website_url) : undefined,
      enabled: Boolean(row.enabled),
      lastStatus: lastStatus as ScraperStatus["lastStatus"],
      lastAttemptAt: row.last_attempt_at ? String(row.last_attempt_at) : null,
      lastSuccessAt,
      staleAfterDays,
      isStale: borked || isStale,
      listingCount: Number(row.listing_count ?? 0),
    };
  }
}
