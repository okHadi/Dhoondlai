import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { productConfig } from "@dhoondlai/product-config";
import { CatalogFilterRail } from "../../../components/catalog-filter-rail";
import { CatalogToolbar } from "../../../components/catalog-toolbar";
import { Icon } from "../../../components/icon";
import { MobileFilterSheet } from "../../../components/mobile-filter-sheet";
import { ProductRow } from "../../../components/product-row";
import { SiteFooter } from "../../../components/site-footer";
import { SiteHeader } from "../../../components/site-header";
import { StructuredData } from "../../../components/structured-data";
import { getProducts } from "../../../lib/catalog";
import { catalogHref, parseCatalogState, type CatalogSearchParams } from "../../../lib/catalog-state";
import { categoryLabel } from "../../../lib/format";

const categorySlugs = new Set<string>(productConfig.categories.map((category) => category.key));
type Props = { params: Promise<{ slug: string }>; searchParams: Promise<CatalogSearchParams> };

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params;
  const raw = await searchParams;
  if (!categorySlugs.has(slug)) return { title: "Category not found", robots: { index: false, follow: false } };
  const label = categoryLabel(slug);
  const { query } = parseCatalogState(raw, slug);
  const hasFilters = Boolean(query.q || query.vendor || query.availability || query.minPrice !== undefined || query.maxPrice !== undefined || query.sort !== "best_value");
  const canonical = !hasFilters && query.page > 1 ? `/categories/${slug}?page=${query.page}` : `/categories/${slug}`;
  return { title: `${label} prices in Pakistan`, description: `Compare current ${label.toLowerCase()} prices, stock, and store offers in Pakistan.`, alternates: { canonical }, robots: hasFilters ? { index: false, follow: true } : { index: true, follow: true } };
}

export default async function CategoryPage({ params, searchParams }: Props) {
  const { slug } = await params;
  const raw = await searchParams;
  if (!categorySlugs.has(slug)) notFound();
  const { query, view } = parseCatalogState(raw, slug);
  const data = await getProducts(query);
  const hasActiveFilters = Boolean(query.q || query.vendor || query.availability || query.minPrice !== undefined || query.maxPrice !== undefined);
  if (data.total > 0 && query.page > data.totalPages) notFound();
  const label = categoryLabel(slug);
  const pathname = `/categories/${slug}`;
  const pageHref = (page: number) => catalogHref(pathname, query, view, { page });

  return <>
    <StructuredData data={{ "@context": "https://schema.org", "@type": "CollectionPage", name: `${label} prices in Pakistan`, url: `${productConfig.publicUrl}${pathname}`, mainEntity: { "@type": "ItemList", numberOfItems: data.items.length, itemListElement: data.items.map((product, index) => ({ "@type": "ListItem", position: index + 1, url: `${productConfig.publicUrl}/products/${product.slug}`, name: product.title })) } }} />
    <SiteHeader mobileTitle={label} mobileMeta={data.total.toLocaleString()} />
    <main className="catalog-page">
      <div className="catalog-title-row"><div><h1>{label}</h1><span className="catalog-count">{data.total.toLocaleString()} parts</span></div><CatalogToolbar sort={query.sort} view={view} /></div>
      <form className="catalog-search" action={pathname}><Icon name="search" size={17} /><label className="sr-only" htmlFor="category-search">Search {label.toLowerCase()}</label><input id="category-search" name="q" defaultValue={query.q} placeholder={`Search ${label.toLowerCase()}, brands, models…`} />{query.vendor ? <input type="hidden" name="vendor" value={query.vendor} /> : null}{query.availability ? <input type="hidden" name="availability" value={query.availability} /> : null}{query.minPrice !== undefined ? <input type="hidden" name="minPrice" value={query.minPrice} /> : null}{query.maxPrice !== undefined ? <input type="hidden" name="maxPrice" value={query.maxPrice} /> : null}{query.sort !== "best_value" ? <input type="hidden" name="sort" value={query.sort} /> : null}{view !== "list" ? <input type="hidden" name="view" value={view} /> : null}<button type="submit">Search</button></form>
      <MobileFilterSheet query={query} data={data} view={view} categoryPath={pathname} />
      <div className="catalog-body">
        <CatalogFilterRail pathname={pathname} query={query} view={view} data={data} />
        <section className="catalog-results"><div className="results-head"><span>{data.total.toLocaleString()} results</span><span className="muted">current published listings</span></div><div className={`catalog-table catalog-view-${view}`}><div className="catalog-head"><span>Product</span><span>Lowest price</span><span>Range</span><span>Sellers</span><span>Status</span><span aria-hidden="true" /></div>{data.items.length ? data.items.map((product) => <ProductRow key={product.id} product={product} variant="catalog" />) : <div className="empty-state"><h2>{hasActiveFilters ? "No matching parts" : `No current ${label.toLowerCase()} listings`}</h2><p>{hasActiveFilters ? "Try another search or clear the filters." : "Verified prices will appear after the next vendor update."}</p>{hasActiveFilters ? <Link className="button button-secondary empty-state-action" href={pathname}>Clear filters</Link> : null}</div>}</div>
          {data.totalPages > 1 ? <nav className="pagination" aria-label={`${label} pages`}><span>Showing {(query.page - 1) * query.limit + 1}–{Math.min(query.page * query.limit, data.total)} of {data.total.toLocaleString()}</span><span>{query.page > 1 ? <Link href={pageHref(query.page - 1)} aria-label="Previous page"><Icon name="arrow-left" size={14} /></Link> : <span className="disabled" aria-hidden="true"><Icon name="arrow-left" size={14} /></span>}{query.page < data.totalPages ? <Link href={pageHref(query.page + 1)} aria-label="Next page"><Icon name="arrow-right" size={14} /></Link> : <span className="disabled" aria-hidden="true"><Icon name="arrow-right" size={14} /></span>}</span></nav> : null}
        </section>
      </div>
    </main>
    <SiteFooter />
  </>;
}
