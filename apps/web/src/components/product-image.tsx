"use client";

import { useEffect, useState } from "react";
import type { Product } from "@dhoondlai/contracts";
import { fallbackProductImages, productImageUrl } from "../lib/images";

export function ProductImage({ product, large = false }: { product: Pick<Product, "title" | "category" | "imageUrl" | "offers">; large?: boolean }) {
  const fallback = fallbackProductImages[product.category] ?? fallbackProductImages.processors;
  const candidate = productImageUrl(product);
  const [src, setSrc] = useState(candidate);

  useEffect(() => {
    setSrc(candidate);
  }, [candidate]);

  return (
    <div className={`product-image${large ? " product-image-large" : ""}`}>
      <img
        src={src}
        alt={`${product.title} product image`}
        loading={large ? "eager" : "lazy"}
        decoding="async"
        onError={() => setSrc((current) => current === fallback ? current : fallback)}
      />
    </div>
  );
}
