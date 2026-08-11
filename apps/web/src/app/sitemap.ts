import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  return [{ url: "https://dhoondlai.com", lastModified: new Date() }];
}
