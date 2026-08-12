"use client";

import { useState } from "react";
import { vendorFaviconUrl } from "../lib/vendors";

export function VendorLogo({ vendor, displayName, websiteUrl, size = "normal" }: { vendor: string; displayName: string; websiteUrl?: string; size?: "normal" | "small" }) {
  const [failed, setFailed] = useState(false);
  const favicon = websiteUrl ? vendorFaviconUrl(websiteUrl) : null;
  if (!favicon || failed) return <span className={`vendor-logo vendor-logo-fallback vendor-logo-${size}`} aria-label={`${displayName} logo`}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10.5 12 4l8 6.5v8.25a1.25 1.25 0 0 1-1.25 1.25H5.25A1.25 1.25 0 0 1 4 18.75V10.5Z" fill="none" stroke="currentColor" strokeWidth="1.6"/><path d="M8 20v-5.5h8V20M7 10h10" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg></span>;
  return <img className={`vendor-logo vendor-logo-${size}`} src={favicon} alt="" aria-hidden="true" loading="lazy" onError={() => setFailed(true)} data-vendor={vendor} />;
}
