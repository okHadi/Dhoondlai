"use client";

import { useMemo, useState } from "react";
import type { ScraperStatus } from "@dhoondlai/contracts";
import { Icon } from "./icon";
import { StatusBadge, statusUpdated } from "./status-badge";
import { VendorLogo } from "./vendor-logo";
import { vendorWebsiteUrl } from "../lib/vendors";

export function VendorTable({ vendors }: { vendors: ScraperStatus[] }) {
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const filtered = useMemo(() => vendors.filter((vendor) => vendor.displayName.toLowerCase().includes(query.trim().toLowerCase())), [vendors, query]);
  const visible = showAll ? filtered : filtered.slice(0, 5);
  return <>
    <div className="vendor-search"><Icon name="search" size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search vendors" aria-label="Search vendors" /></div>
    <div className="vendor-table" role="table" aria-label="Vendor freshness">
      <div className="vendor-table-head" role="row"><span role="columnheader">Vendor</span><span role="columnheader">Status</span><span role="columnheader">Listings</span><span role="columnheader">Last updated</span><span aria-hidden="true" /></div>
      {visible.map((vendor) => <div className="vendor-row" role="row" key={vendor.vendor}>
        <span className="vendor-name" role="cell"><VendorLogo vendor={vendor.vendor} displayName={vendor.displayName} websiteUrl={vendorWebsiteUrl(vendor)} /><span>{vendor.displayName}</span></span>
        <span role="cell"><StatusBadge status={vendor} /></span>
        <span role="cell">{vendor.listingCount.toLocaleString()}</span>
        <span className="muted" role="cell">{statusUpdated(vendor)}</span>
        {vendorWebsiteUrl(vendor) ? <a className="vendor-external" href={vendorWebsiteUrl(vendor)} target="_blank" rel="noreferrer" aria-label={`Visit ${vendor.displayName}`}><Icon name="external" size={14} /></a> : <span aria-hidden="true" />}
      </div>)}
    </div>
    {filtered.length > 5 ? <button className="button button-secondary center-button show-more" type="button" onClick={() => setShowAll((value) => !value)}>{showAll ? "Show fewer vendors" : "Show more vendors"}<Icon name="chevron-down" size={14} /></button> : null}
  </>;
}
