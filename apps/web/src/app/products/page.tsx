import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { productConfig } from "@dhoondlai/product-config";
import { CatalogFilterRail } from "../../components/catalog-filter-rail";
import { CatalogToolbar } from "../../components/catalog-toolbar";
import { Icon } from "../../components/icon";
import { MobileFilterSheet } from "../../components/mobile-filter-sheet";
import { ProductRow } from "../../components/product-row";
import { SiteFooter } from "../../components/site-footer";
import { SiteHeader } from "../../components/site-header";
import { StructuredData } from "../../components/structured-data";
import { getProducts } from "../../lib/catalog";
import { catalogHref, firstParam, parseCatalogState, type CatalogSearchParams } from "../../lib/catalog-state";

type SearchParams = Promise<CatalogSearchParams>;

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const params = await searchParams;
  const page = Number(firstParam(params.page) ?? "1");
  const hasFilters = Object.entries(params).some(([key, value]) => !["page", "view"].includes(key) && value !== undefined && value !== "" && !(key === "sort" && value === "best_value"));
  const canonical = !hasFilters && page > 1 ? `/products?page=${page}` : "/products";
  return { title: "All PC parts and prices in Pakistan", description: "Search and compare current processors, graphics cards, memory, storage, and other PC parts in Pakistan.", alternates: { canonical }, robots: hasFilters ? { index: false, follow: true } : { index: true, follow: true } };
}

export default async function ProductsPage({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const { query, view } = parseCatalogState(params);
  const data = await getProducts(query);
  const hasActiveFilters = Boolean(query.q || query.category || query.vendor || query.availability || query.minPrice !== undefined || query.maxPrice !== undefined);
  if (data.total > 0 && query.page > data.totalPages) notFound();
  const pageHref = (page: number) => catalogHref("/products", query, view, { page });

  return <>
    <StructuredData data={{ "@context": "https://schema.org", "@type": "CollectionPage", name: "All PC parts and prices in Pakistan", url: `${productConfig.publicUrl}/products`, mainEntity: { "@type": "ItemList", numberOfItems: data.items.length, itemListElement: data.items.map((product, index) => ({ "@type": "ListItem", position: index + 1, url: `${productConfig.publicUrl}/products/${product.slug}`, name: product.title })) } }} />
    <SiteHeader mobileTitle="All parts" mobileMeta={data.total.toLocaleString()} />
    <main className="catalog-page">
      <div className="catalog-title-row"><div><h1>All parts</h1><span className="catalog-count">{data.total.toLocaleString()} parts</span></div><CatalogToolbar sort={query.sort} view={view} /></div>
      <form className="catalog-search" action="/products"><Icon name="search" size={17} /><label className="sr-only" htmlFor="catalog-search">Search parts, brands, models</label><input id="catalog-search" name="q" defaultValue={query.q} placeholder="Search parts, brands, models…" />{query.category ? <input type="hidden" name="category" value={query.category} /> : null}{query.vendor ? <input type="hidden" name="vendor" value={query.vendor} /> : null}{query.availability ? <input type="hidden" name="availability" value={query.availability} /> : null}{query.minPrice !== undefined ? <input type="hidden" name="minPrice" value={query.minPrice} /> : null}{query.maxPrice !== undefined ? <input type="hidden" name="maxPrice" value={query.maxPrice} /> : null}{query.sort !== "best_value" ? <input type="hidden" name="sort" value={query.sort} /> : null}{view !== "list" ? <input type="hidden" name="view" value={view} /> : null}<button type="submit">Search</button></form>
      <MobileFilterSheet query={query} data={data} view={view} />
      <div className="catalog-body">
        <CatalogFilterRail pathname="/products" query={query} view={view} data={data} />
        <section className="catalog-results"><div className="results-head"><span>{data.total.toLocaleString()} results</span><span className="muted">current published listings</span></div><div className={`catalog-table catalog-view-${view}`}><div className="catalog-head"><span>Product</span><span>Lowest price</span><span>Range</span><span>Sellers</span><span>Status</span><span aria-hidden="true" /></div>{data.items.length ? data.items.map((product) => <ProductRow key={product.id} product={product} variant="catalog" />) : <div className="empty-state"><h2>{hasActiveFilters ? "No matching parts" : "No current listings"}</h2><p>{hasActiveFilters ? "Try another search or clear the filters." : "Verified prices will appear after the next vendor update."}</p>{hasActiveFilters ? <Link className="button button-secondary empty-state-action" href="/products">Clear filters</Link> : null}</div>}</div>
          {data.totalPages > 1 ? <nav className="pagination" aria-label="Catalogue pages"><span>Showing {(query.page - 1) * query.limit + 1}–{Math.min(query.page * query.limit, data.total)} of {data.total.toLocaleString()}</span><span>{query.page > 1 ? <Link href={pageHref(query.page - 1)} aria-label="Previous page"><Icon name="arrow-left" size={14} /></Link> : <span className="disabled" aria-hidden="true"><Icon name="arrow-left" size={14} /></span>}{query.page < data.totalPages ? <Link href={pageHref(query.page + 1)} aria-label="Next page"><Icon name="arrow-right" size={14} /></Link> : <span className="disabled" aria-hidden="true"><Icon name="arrow-right" size={14} /></span>}</span></nav> : null}
        </section>
      </div>
    </main>
    <SiteFooter />
  </>;
}
