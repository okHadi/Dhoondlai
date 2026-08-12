/**
 * A purchase link must resolve to a concrete HTTPS page, not a vendor home or
 * catalogue root. Scraped offers should already satisfy this; the guard keeps
 * preview data and malformed records from creating misleading buy buttons.
 */
export function isDirectProductLink(value: string | undefined): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    const path = url.pathname.replace(/\/+$/, "").toLowerCase();
    const blockedPaths = ["", "/", "/shop", "/products", "/collections", "/cart", "/account", "/search"];
    const blockedPrefixes = ["/product-category/", "/category/", "/collections/", "/search/"];
    if (blockedPaths.includes(path) || blockedPrefixes.some((prefix) => path.startsWith(prefix))) return false;
    return Boolean(url.hostname);
  } catch {
    return false;
  }
}
