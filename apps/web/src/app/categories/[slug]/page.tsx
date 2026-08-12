import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter } from "../../../components/site-footer";
import { SiteHeader } from "../../../components/site-header";
import { ProductRow } from "../../../components/product-row";
import { MobileFilterSheet } from "../../../components/mobile-filter-sheet";
import { StructuredData } from "../../../components/structured-data";
import { Icon } from "../../../components/icon";
import { getProducts } from "../../../lib/catalog";
import { categoryLabel } from "../../../lib/format";

const categorySlugs = new Set(["processors", "graphics-cards", "memory", "storage", "motherboards"]);
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  if (!categorySlugs.has(slug)) return { title: "Category not found", robots: { index: false, follow: false } };
  const label = categoryLabel(slug);
  return { title: `${label} prices in Pakistan`, description: `Compare current ${label.toLowerCase()} prices, stock, and store offers in Pakistan.`, alternates: { canonical: `/categories/${slug}` } };
}

export default async function CategoryPage({ params }: Props) {
  const { slug } = await params;
  if (!categorySlugs.has(slug)) notFound();
  const query = { category: slug, sort: "best_value" as const, page: 1, limit: 24 };
  const data = await getProducts(query);
  const label = categoryLabel(slug);
  return <><StructuredData data={{ "@context": "https://schema.org", "@type": "CollectionPage", name: `${label} prices in Pakistan`, url: `https://dhoondlai.com/categories/${slug}`, mainEntity: { "@type": "ItemList", numberOfItems: data.items.length, itemListElement: data.items.map((product, index) => ({ "@type": "ListItem", position: index + 1, url: `https://dhoondlai.com/products/${product.slug}`, name: product.title })) } }} /><SiteHeader mobileTitle={label} mobileMeta={data.total.toLocaleString()} /><main className="catalog-page">
    <div className="catalog-title-row"><div><h1>{label}</h1><span className="catalog-count">{data.total.toLocaleString()} parts</span></div><div className="catalog-view-controls"><button className="sort-control" type="button"><Icon name="sort" size={15} />Best value<Icon name="chevron-down" size={14} /></button><button className="view-control active" type="button" aria-label="List view"><Icon name="list" size={16} /></button><button className="view-control" type="button" aria-label="Grid view"><Icon name="grid" size={16} /></button></div></div>
    <form className="catalog-search" action="/products"><Icon name="search" size={17} /><label className="sr-only" htmlFor="category-search">Search parts, brands, models</label><input id="category-search" name="q" placeholder={`Search ${label.toLowerCase()}, brands, models…`} /><input type="hidden" name="category" value={slug} /><button type="submit">Search</button></form>
    <MobileFilterSheet query={query} data={data} />
    <div className="catalog-body"><aside className="filter-rail"><div className="filter-head"><h2>Filters</h2><button type="reset" className="filter-reset">Reset</button></div><div className="filter-section"><span className="filter-label">Category</span>{data.facets.categories.map((item) => <Link className={`filter-option ${item.key === slug ? "active" : ""}`} key={item.key} href={`/categories/${item.key}`}>{categoryLabel(item.label)}<span>{item.count}</span></Link>)}</div><div className="filter-section"><span className="filter-label">Availability</span><span className="filter-option active">All listings</span><span className="filter-option">In stock</span></div></aside><section className="catalog-results"><div className="results-head"><span>{data.total.toLocaleString()} results</span><span className="muted">updated moments ago</span></div><div className="catalog-table"><div className="catalog-head"><span>Product</span><span>Lowest price</span><span>Range</span><span>Sellers</span><span>Status</span><span aria-hidden="true" /></div>{data.items.length ? data.items.map((product) => <ProductRow key={product.id} product={product} variant="catalog" />) : <div className="empty-state"><h2>No current listings</h2><p>We are waiting for a fresh check from this category.</p></div>}</div></section></div>
  </main><SiteFooter /></>;
}
