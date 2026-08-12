"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import type { ProductListQuery, ProductListResponse } from "@dhoondlai/contracts";
import type { CatalogView } from "../lib/catalog-state";
import { categoryLabel } from "../lib/format";
import { Icon } from "./icon";

export function MobileFilterSheet({ query, data, view, categoryPath }: { query: ProductListQuery; data: ProductListResponse; view: CatalogView; categoryPath?: string }) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const pathname = usePathname();
  const current = useSearchParams();
  const router = useRouter();
  const dialogRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const resetPath = categoryPath ?? "/products";
  const activeCount = [query.category && !categoryPath, query.vendor, query.availability, query.minPrice !== undefined, query.maxPrice !== undefined].filter(Boolean).length;

  function update(name: string, value?: string) {
    const params = new URLSearchParams(current.toString());
    if (!value || (name === "sort" && value === "best_value")) params.delete(name);
    else params.set(name, value);
    params.delete("page");
    const search = params.toString();
    setOpen(false);
    startTransition(() => router.push(search ? `${pathname}?${search}` : pathname));
  }

  function clearFilters() {
    setOpen(false);
    startTransition(() => router.push(resetPath));
  }

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const selectedCategory = String(formData.get("category") ?? "");
    const targetPath = selectedCategory ? `/categories/${selectedCategory}` : "/products";
    const params = new URLSearchParams();
    for (const [key, value] of formData.entries()) {
      if (key === "category" || !String(value)) continue;
      params.set(key, String(value));
    }
    setOpen(false);
    const search = params.toString();
    startTransition(() => router.push(search ? `${targetPath}?${search}` : targetPath));
  }

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const dialog = dialogRef.current;
    const focusable = () => Array.from(dialog?.querySelectorAll<HTMLElement>('button:not([disabled]), select:not([disabled]), input:not([disabled]), a[href]') ?? []);
    focusable()[0]?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return <>
    <div className={`mobile-filter-bar${pending ? " is-pending" : ""}`} aria-busy={pending}><span>{data.total.toLocaleString()} parts</span><div className="mobile-filter-actions"><button ref={triggerRef} type="button" onClick={() => setOpen(true)}><Icon name="sliders" size={14} />Filter{activeCount ? ` (${activeCount})` : ""}</button><select name="sort" value={query.sort} aria-label="Sort products" onChange={(event) => update("sort", event.target.value)}><option value="best_value">Best value</option><option value="lowest_price">Lowest price</option><option value="newest">Recently checked</option></select></div></div>
    {open ? <div ref={dialogRef} className="filter-overlay" role="dialog" aria-modal="true" aria-label="Filters"><button className="filter-scrim" type="button" aria-label="Close filters" onClick={() => { setOpen(false); triggerRef.current?.focus(); }} /><form className="filter-sheet" onSubmit={applyFilters}><span className="sheet-handle" aria-hidden="true" /><header><h2>Filters</h2><span>{activeCount ? `${activeCount} active` : ""}</span><button type="button" aria-label="Close filters" onClick={() => { setOpen(false); triggerRef.current?.focus(); }}>×</button></header>
      <div className="applied-chips">{query.category && !categoryPath ? <span>{categoryLabel(query.category)} <button type="button" aria-label="Remove category filter" onClick={() => update("category")}>×</button></span> : null}{query.vendor ? <span>{data.facets.vendors.find((item) => item.key === query.vendor)?.label ?? query.vendor} <button type="button" aria-label="Remove vendor filter" onClick={() => update("vendor")}>×</button></span> : null}{query.availability ? <span>{categoryLabel(query.availability)} <button type="button" aria-label="Remove availability filter" onClick={() => update("availability")}>×</button></span> : null}</div>
      <label>Category<select name="category" defaultValue={query.category ?? ""}><option value="">All parts</option>{data.facets.categories.map((item) => <option key={item.key} value={item.key}>{categoryLabel(item.label)} ({item.count.toLocaleString()})</option>)}</select></label>
      <label>Vendor<select name="vendor" defaultValue={query.vendor ?? ""}><option value="">All vendors</option>{data.facets.vendors.map((item) => <option key={item.key} value={item.key}>{item.label} ({item.count.toLocaleString()})</option>)}</select></label>
      <div className="sheet-price"><label>Min price<input name="minPrice" inputMode="numeric" min="0" defaultValue={query.minPrice ?? ""} placeholder="Rs —" /></label><label>Max price<input name="maxPrice" inputMode="numeric" min="0" defaultValue={query.maxPrice ?? ""} placeholder="Rs —" /></label></div>
      <label>Availability<select name="availability" defaultValue={query.availability ?? ""}><option value="">All listings</option><option value="in_stock">In stock</option><option value="out_of_stock">Out of stock</option></select></label>
      {query.q ? <input type="hidden" name="q" value={query.q} /> : null}{query.sort !== "best_value" ? <input type="hidden" name="sort" value={query.sort} /> : null}{view !== "list" ? <input type="hidden" name="view" value={view} /> : null}
      <div className="sheet-actions"><button type="button" className="button button-secondary" onClick={clearFilters}>Clear</button><button type="submit" className="button">Apply filters</button></div></form></div> : null}
  </>;
}
