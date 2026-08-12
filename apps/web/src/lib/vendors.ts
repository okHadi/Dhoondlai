import { productConfig } from "@dhoondlai/product-config";
import type { ScraperStatus } from "@dhoondlai/contracts";

export function vendorWebsiteUrl(vendor: Pick<ScraperStatus, "vendor" | "websiteUrl">) {
  return vendor.websiteUrl ?? productConfig.vendors.find((item) => item.key === vendor.vendor)?.websiteUrl;
}

export function vendorFaviconUrl(websiteUrl: string) {
  try {
    const hostname = new URL(websiteUrl).hostname;
    return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(hostname)}&sz=64`;
  } catch {
    return null;
  }
}
