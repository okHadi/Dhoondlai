import { neon } from "@neondatabase/serverless";
import type { Product, ProductListQuery } from "@dhoondlai/contracts";
import type { ProductRepository } from "./product.repository";

type ProductRow = {
  id: string;
  vendor: string;
  title: string;
  url: string;
  price: number | string | null;
  currency: string | null;
  observed_at: string;
};

export class NeonProductRepository implements ProductRepository {
  constructor(private readonly databaseUrl: string) {}

  async list(query: ProductListQuery): Promise<Product[]> {
    const sql = neon(this.databaseUrl);
    const rows = (await sql`
      select id, vendor, title, url, price, currency, observed_at
      from public_products
      where (${query.vendor ?? null} is null or vendor = ${query.vendor ?? null})
        and (${query.q ?? null} is null or title ilike ${query.q ? `%${query.q}%` : null})
      order by observed_at desc
      limit ${query.limit}
    `) as ProductRow[];

    return rows.map((row) => ({
      id: row.id,
      vendor: row.vendor,
      title: row.title,
      url: row.url,
      price: row.price === null ? null : Number(row.price),
      currency: row.currency,
      observedAt: new Date(row.observed_at).toISOString(),
    }));
  }
}
