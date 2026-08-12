"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import type { CatalogView } from "../lib/catalog-state";
import { Icon } from "./icon";

export function CatalogToolbar({ sort, view }: { sort: "best_value" | "lowest_price" | "newest"; view: CatalogView }) {
  const pathname = usePathname();
  const current = useSearchParams();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function update(name: "sort" | "view", value: string) {
    const params = new URLSearchParams(current.toString());
    if ((name === "sort" && value === "best_value") || (name === "view" && value === "list")) params.delete(name);
    else params.set(name, value);
    params.delete("page");
    const search = params.toString();
    startTransition(() => router.push(search ? `${pathname}?${search}` : pathname));
  }

  return <div className={`catalog-view-controls${pending ? " is-pending" : ""}`} aria-busy={pending}>
    <label className="sort-control"><Icon name="sort" size={15} /><span className="sr-only">Sort products</span><select value={sort} onChange={(event) => update("sort", event.target.value)} aria-label="Sort products"><option value="best_value">Best value</option><option value="lowest_price">Lowest price</option><option value="newest">Recently checked</option></select><Icon name="chevron-down" size={14} /></label>
    <button className={`view-control${view === "list" ? " active" : ""}`} type="button" aria-label="List view" aria-pressed={view === "list"} onClick={() => update("view", "list")}><Icon name="list" size={16} /></button>
    <button className={`view-control${view === "grid" ? " active" : ""}`} type="button" aria-label="Grid view" aria-pressed={view === "grid"} onClick={() => update("view", "grid")}><Icon name="grid" size={16} /></button>
  </div>;
}
