export function GET() {
  return new Response(`# Dhoondlai\n\nDhoondlai compares public PC part prices and availability from Pakistani stores.\n\n## Useful pages\n- https://dhoondlai.com/\n- https://dhoondlai.com/products\n- https://dhoondlai.com/categories/processors\n- https://dhoondlai.com/categories/graphics-cards\n- https://dhoondlai.com/methodology\n\nPrices are informational, may change, and link to the vendor for checkout.`, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
