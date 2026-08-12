import type { MetadataRoute } from "next";
import { productConfig } from "@dhoondlai/product-config";
import { fallbackProducts, getHome, getProducts } from "../lib/catalog";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const home = await getHome();
  const catalogue = await getProducts({ page: 1, limit: 100, sort: "newest" });
  const products = catalogue.items.length ? catalogue.items : (home.latest.length ? home.latest : fallbackProducts);
  const generatedAt = new Date();
  const staticPages = ["", "/products", "/request-vendor", "/about", "/methodology", "/privacy", "/terms"];
  const categoryPages = home.categories.map((category) => `/categories/${category.key}`);
  return [...staticPages.map((path) => ({ url: `${productConfig.publicUrl}${path}`, lastModified: generatedAt, changeFrequency: "daily" as const })), ...categoryPages.map((path) => ({ url: `${productConfig.publicUrl}${path}`, lastModified: generatedAt, changeFrequency: "daily" as const })), ...products.map((product) => ({ url: `${productConfig.publicUrl}/products/${product.slug}`, lastModified: new Date(product.observedAt), changeFrequency: "daily" as const }))];
}
