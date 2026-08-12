import type { Product } from "@dhoondlai/contracts";

export const fallbackProductImages: Record<string, string> = {
  "graphics-cards": "/products/gpu.svg",
  processors: "/products/processor.svg",
  memory: "/products/memory.svg",
  storage: "/products/storage.svg",
  motherboards: "/products/motherboard.svg",
  "power-supplies": "/products/psu.svg",
};

export function productImageUrl(product: Pick<Product, "category" | "imageUrl" | "offers">) {
  return product.offers?.find((offer) => offer.imageUrl)?.imageUrl
    ?? product.imageUrl
    ?? fallbackProductImages[product.category]
    ?? fallbackProductImages.processors;
}

export function absoluteImageUrl(value: string) {
  return value.startsWith("/") ? `https://dhoondlai.com${value}` : value;
}
