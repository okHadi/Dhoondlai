import type { MetadataRoute } from "next";
import { productConfig } from "@dhoondlai/product-config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/api/", "/_next/"] },
      { userAgent: ["GPTBot", "ChatGPT-User", "PerplexityBot", "ClaudeBot", "anthropic-ai", "Google-Extended", "Bingbot"], allow: "/" },
    ],
    sitemap: `${productConfig.publicUrl}/sitemap.xml`,
  };
}
