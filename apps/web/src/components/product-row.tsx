import Link from "next/link";
import type { Product } from "@dhoondlai/contracts";
import { categoryLabel, formatPrice } from "../lib/format";
import { ProductImage } from "./product-image";

function availabilityFor(product: Product) {
  if (product.availability) return product.availability;
  const offers = product.offers ?? [];
  if (offers.some((offer) => offer.availability === "in_stock")) return "in_stock";
  if (offers.some((offer) => offer.availability === "low_stock")) return "low_stock";
  if (offers.some((offer) => offer.availability === "backorder")) return "backorder";
  if (offers.some((offer) => offer.availability === "out_of_stock")) return "out_of_stock";
  return "unknown";
}

export function ProductRow({ product, variant = "feed" }: { product: Product; variant?: "feed" | "catalog" }) {
  const availability = availabilityFor(product);
  const availabilityLabel = availability.replaceAll("_", " ");
  if (variant === "catalog") return <article className="product-row catalog-row">
    <div className="catalog-product-cell"><ProductImage product={product} /><div className="product-row-main"><Link href={`/products/${product.slug}`} className="product-title">{product.title}</Link><p className="muted">{product.model ?? categoryLabel(product.category)}</p><span className={`catalog-mobile-status catalog-status-${availability}`}><i aria-hidden="true" />{availabilityLabel}</span></div></div>
    <div className="catalog-price"><strong>{formatPrice(product.lowestPrice, product.currency)}</strong><span>{product.offerCount} sellers</span></div>
    <div className="catalog-range">{product.lowestPrice === null || product.highestPrice === null ? "—" : `${formatPrice(product.lowestPrice, product.currency)}–${formatPrice(product.highestPrice, product.currency)}`}</div>
    <div className="catalog-sellers">{product.offerCount}</div>
    <span className={`catalog-status catalog-status-${availability}`}><i aria-hidden="true" />{availabilityLabel}</span>
    <div className="catalog-arrow" aria-hidden="true">›</div>
  </article>;
  const specification = product.category === "graphics-cards"
    ? product.specs.VRAM ?? product.model
    : product.category === "processors"
      ? [product.specs.Cores, product.specs.Threads].filter(Boolean).join(" / ")
      : product.category === "memory"
        ? product.specs.Configuration ?? product.specs.Capacity
        : product.category === "power-supplies"
          ? product.specs.Rating
          : null;
  const range = product.lowestPrice === null || product.highestPrice === null
    ? null
    : `${formatPrice(product.lowestPrice, product.currency)} – ${formatPrice(product.highestPrice, product.currency)}`;
  return (
    <article className="product-row">
      <ProductImage product={product} />
      <div className="product-row-main">
        <Link href={`/products/${product.slug}`} className="product-title">{product.title}</Link>
        <p className="muted">{specification ? `${specification} · ` : ""}{product.offerCount} {product.offerCount === 1 ? "vendor" : "vendors"}</p>
      </div>
      <div className="product-row-price"><strong>{formatPrice(product.lowestPrice, product.currency)}</strong>{range ? <span>{range}</span> : null}</div>
      <span className="product-row-chevron" aria-hidden="true">›</span>
    </article>
  );
}
