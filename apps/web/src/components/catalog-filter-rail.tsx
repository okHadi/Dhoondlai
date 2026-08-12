import Link from "next/link";
import type { ProductListQuery, ProductListResponse } from "@dhoondlai/contracts";
import { catalogHref, type CatalogView } from "../lib/catalog-state";
import { categoryLabel } from "../lib/format";

const availabilityOptions = [
  { value: undefined, label: "All listings" },
  { value: "in_stock", label: "In stock" },
  { value: "out_of_stock", label: "Out of stock" },
] as const;

export function CatalogFilterRail({ pathname, query, view, data }: { pathname: string; query: ProductListQuery; view: CatalogView; data: ProductListResponse }) {
  const preserved = { availability: query.availability, minPrice: query.minPrice, maxPrice: query.maxPrice, sort: query.sort === "best_value" ? undefined : query.sort, view: view === "list" ? undefined : view };
  return <aside className="filter-rail">
    <div className="filter-head"><h2>Filters</h2><Link className="filter-reset" href={pathname.startsWith("/categories/") ? pathname : "/products"}>Reset</Link></div>
    <div className="filter-section"><span className="filter-label">Category</span>
      <Link className={`filter-option${query.category ? "" : " active"}`} href={catalogHref("/products", query, view, { ...preserved, category: undefined, page: undefined })}>All parts<span>{data.facets.categories.reduce((sum, item) => sum + item.count, 0).toLocaleString()}</span></Link>
      {data.facets.categories.map((item) => <Link className={`filter-option${query.category === item.key ? " active" : ""}`} key={item.key} href={catalogHref(`/categories/${item.key}`, query, view, { ...preserved, category: undefined, page: undefined })}>{categoryLabel(item.label)}<span>{item.count.toLocaleString()}</span></Link>)}
    </div>
    <div className="filter-section"><span className="filter-label">Vendor</span>
      <Link className={`filter-option${query.vendor ? "" : " active"}`} href={catalogHref(pathname, query, view, { vendor: undefined, page: undefined })}>All vendors<span>{data.total.toLocaleString()}</span></Link>
      {data.facets.vendors.map((item) => <Link className={`filter-option${query.vendor === item.key ? " active" : ""}`} key={item.key} href={catalogHref(pathname, query, view, { vendor: item.key, page: undefined })}>{item.label}<span>{item.count.toLocaleString()}</span></Link>)}
    </div>
    <form action={pathname}>
      {query.q ? <input type="hidden" name="q" value={query.q} /> : null}
      {query.vendor ? <input type="hidden" name="vendor" value={query.vendor} /> : null}
      {query.availability ? <input type="hidden" name="availability" value={query.availability} /> : null}
      {query.sort !== "best_value" ? <input type="hidden" name="sort" value={query.sort} /> : null}
      {view !== "list" ? <input type="hidden" name="view" value={view} /> : null}
      <div className="filter-section"><span className="filter-label">Price</span><div className="price-inputs"><label className="price-input"><span>Rs</span><input name="minPrice" inputMode="numeric" min="0" defaultValue={query.minPrice ?? ""} placeholder="—" aria-label="Minimum price" /></label><span>–</span><label className="price-input"><span>Rs</span><input name="maxPrice" inputMode="numeric" min="0" defaultValue={query.maxPrice ?? ""} placeholder="—" aria-label="Maximum price" /></label></div></div>
      <button className="button button-secondary filter-apply" type="submit">Apply price</button>
    </form>
    <div className="filter-section availability-filter"><span className="filter-label">Availability</span>{availabilityOptions.map((option) => <Link className={`filter-option${query.availability === option.value ? " active" : ""}`} key={option.label} href={catalogHref(pathname, query, view, { availability: option.value, page: undefined })}><span className="radio-mark" aria-hidden="true" />{option.label}</Link>)}</div>
  </aside>;
}
