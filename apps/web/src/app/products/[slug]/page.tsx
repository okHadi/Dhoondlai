import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SiteFooter } from "../../../components/site-footer";
import { SiteHeader } from "../../../components/site-header";
import { ProductImage } from "../../../components/product-image";
import { StructuredData } from "../../../components/structured-data";
import { VendorLogo } from "../../../components/vendor-logo";
import { Icon } from "../../../components/icon";
import { getProduct } from "../../../lib/catalog";
import {
  categoryLabel,
  formatPrice,
  formatRelativeDate,
} from "../../../lib/format";
import { absoluteImageUrl, productImageUrl } from "../../../lib/images";
import { isDirectProductLink } from "../../../lib/links";

type Props = { params: Promise<{ slug: string }> };
const categorySlugs = new Set([
  "processors",
  "graphics-cards",
  "memory",
  "storage",
  "motherboards",
]);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  if (categorySlugs.has(slug))
    return {
      title: `${categoryLabel(slug)} prices in Pakistan`,
      alternates: { canonical: `/categories/${slug}` },
    };
  const product = await getProduct(slug);
  if (!product)
    return {
      title: "Product not found",
      robots: { index: false, follow: false },
    };
  const imageUrl = productImageUrl(product);
  return {
    title: `${product.title} price in Pakistan`,
    description: `${product.title} price, specifications, availability, and store offers in Pakistan.`,
    alternates: { canonical: `/products/${product.slug}` },
    openGraph: {
      title: `${product.title} price in Pakistan`,
      description: `Compare current ${product.title} offers in Pakistan.`,
      images: imageUrl
        ? [{ url: absoluteImageUrl(imageUrl), alt: product.title }]
        : undefined,
    },
  };
}

export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  if (categorySlugs.has(slug)) redirect(`/categories/${slug}`);
  const product = await getProduct(slug);
  if (!product) notFound();
  const imageUrl = productImageUrl(product);
  const offers = product.offers ?? [];
  // Never render a purchase action for a vendor root, category, or otherwise
  // malformed URL. Scraped offers are expected to pass this check; it also
  // keeps local preview records from misleading users.
  const displayOffers = offers
    .filter((offer) => isDirectProductLink(offer.url))
    .sort(
      (a, b) =>
        (a.condition === "new" || a.condition === "unknown" ? 0 : 1) -
          (b.condition === "new" || b.condition === "unknown" ? 0 : 1) ||
        (a.price ?? Number.MAX_SAFE_INTEGER) -
        (b.price ?? Number.MAX_SAFE_INTEGER),
    );
  const numericOffers = displayOffers.filter(
    (offer) =>
      offer.price !== null &&
      (offer.condition === "new" || offer.condition === "unknown"),
  );
  const displayedLowestPrice = numericOffers.length
    ? Math.min(
        ...numericOffers.map((offer) => offer.price ?? Number.MAX_SAFE_INTEGER),
      )
    : null;
  const displayedHighestPrice = numericOffers.length
    ? Math.max(...numericOffers.map((offer) => offer.price ?? 0))
    : null;
  const purchaseOffers = numericOffers;
  const trend = product.priceTrend;
  const availability = product.availability ?? "unknown";
  const availabilityLabel = availability.replaceAll("_", " ");
  const trendLabel =
    trend && trend.low !== null && trend.high !== null
      ? `Low ${formatPrice(trend.low, product.currency)} · high ${formatPrice(trend.high, product.currency)}`
      : "Not enough price history";
  const structuredAvailability =
    availability === "in_stock"
      ? "https://schema.org/InStock"
      : availability === "out_of_stock"
        ? "https://schema.org/OutOfStock"
        : availability === "backorder"
          ? "https://schema.org/BackOrder"
          : undefined;
  return (
    <>
      <StructuredData
        data={{
          "@context": "https://schema.org",
          "@graph": [
            {
              "@type": "Product",
              name: product.title,
              image: imageUrl ? [absoluteImageUrl(imageUrl)] : undefined,
              url: `https://dhoondlai.com/products/${product.slug}`,
              description: product.description ?? undefined,
              brand: product.brand
                ? { "@type": "Brand", name: product.brand }
                : undefined,
              model: product.model ?? undefined,
              category: categoryLabel(product.category),
              offers: numericOffers.length
                ? {
                    "@type": "AggregateOffer",
                    priceCurrency: product.currency,
                    lowPrice: Math.min(
                      ...numericOffers.map((offer) => offer.price ?? 0),
                    ),
                    highPrice: Math.max(
                      ...numericOffers.map((offer) => offer.price ?? 0),
                    ),
                    offerCount: numericOffers.length,
                    ...(structuredAvailability
                      ? { availability: structuredAvailability }
                      : {}),
                  }
                : undefined,
            },
            {
              "@type": "BreadcrumbList",
              itemListElement: [
                {
                  "@type": "ListItem",
                  position: 1,
                  name: "All parts",
                  item: "https://dhoondlai.com/products",
                },
                {
                  "@type": "ListItem",
                  position: 2,
                  name: categoryLabel(product.category),
                  item: `https://dhoondlai.com/categories/${product.category}`,
                },
                {
                  "@type": "ListItem",
                  position: 3,
                  name: product.title,
                  item: `https://dhoondlai.com/products/${product.slug}`,
                },
              ],
            },
          ],
        }}
      />
      <SiteHeader
        mobileTitle={product.model ?? product.title}
        mobileMeta={categoryLabel(product.category)}
      />
      <main className="product-page">
        <nav className="product-breadcrumbs" aria-label="Breadcrumb">
          <Link href="/products">All parts</Link>
          <Icon name="chevron-right" size={14} />
          <Link href={`/categories/${product.category}`}>
            {categoryLabel(product.category)}
          </Link>
          <Icon name="chevron-right" size={14} />
          <strong>{product.title}</strong>
        </nav>
        <section className="product-hero">
          <div className="product-image-panel">
            <ProductImage product={product} large />
          </div>
          <div className="product-info">
            <p className="eyebrow">{categoryLabel(product.category)}</p>
            <h1>{product.title}</h1>
            <p className="product-spec">
              {Object.values(product.specs).slice(0, 3).join(" · ")}
            </p>
            <div className="price-block">
              <strong>
                {formatPrice(displayedLowestPrice, product.currency)}
              </strong>
              <span>
                Lowest across {displayOffers.length} vendors ·{" "}
                {formatPrice(displayedLowestPrice, product.currency)} –{" "}
                {formatPrice(displayedHighestPrice, product.currency)}
              </span>
            </div>
            <div className="quick-stats">
              <div className="quick-stat">
                <span>Offers</span>
                <strong>{displayOffers.length}</strong>
              </div>
              <div className="quick-stat">
                <span>Availability</span>
                <span className={`availability availability-${availability}`}>
                  {availabilityLabel}
                </span>
              </div>
              <div className="quick-stat">
                <span>Updated</span>
                <span>{formatRelativeDate(product.observedAt)}</span>
              </div>
            </div>
            <div className="trend-block">
              <div className="trend-head">
                <span>30-DAY RANGE</span>
              </div>
              <p className="trend-summary">{trendLabel}</p>
            </div>
            {purchaseOffers[0] ? (
              <a
                className="button best-offer"
                href={purchaseOffers[0].url}
                target="_blank"
                rel="noopener noreferrer"
              >
                View best offer
              </a>
            ) : (
              <span
                className="button best-offer best-offer-disabled"
                aria-disabled="true"
              >
                Product link unavailable
              </span>
            )}
          </div>
        </section>
        <section className="offers-section">
          <div className="offers-heading">
            <div>
              <h2>Offers</h2>
              <span>{displayOffers.length} vendors</span>
            </div>
            <span className="offers-updated">
              updated {formatRelativeDate(product.observedAt)}
            </span>
          </div>
          <div className="offers-table">
            <div className="offers-head">
              <span>Vendor</span>
              <span>Price</span>
              <span>Warranty</span>
              <span>Availability</span>
              <span>Visit</span>
            </div>
            {displayOffers.length ? (
              displayOffers.map((offer, index) => (
              <article
                className={`offer-card${index === 0 && numericOffers.length ? " best" : ""}`}
                  key={offer.id}
                >
                  <div className="offer-vendor">
                    <VendorLogo
                      vendor={offer.vendor}
                      displayName={offer.vendorName}
                      websiteUrl={offer.url}
                      size="small"
                    />
                    <div>
                      <strong>{offer.vendorName}</strong>
                      <span className="offer-original-title">
                        {offer.title}
                      </span>
                      {offer.condition !== "unknown" ? (
                        <span className="offer-condition">
                          {offer.condition.replaceAll("_", " ")}
                        </span>
                      ) : null}
                    {index === 0 && numericOffers.length ? (
                        <span className="best-tag">Best price</span>
                      ) : null}
                    </div>
                  </div>
                  <span
                  className={`offer-price${index === 0 && numericOffers.length ? " price-accent" : ""}`}
                  >
                    {formatPrice(offer.price, offer.currency)}
                  </span>
                  <span className="offer-meta">
                    {offer.warranty ?? "Not listed"}
                  </span>
                  <span
                    className={`availability availability-${offer.availability}`}
                  >
                    {offer.availability.replaceAll("_", " ")}
                  </span>
                  <a
                    className="visit-link"
                    href={offer.url}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Visit <Icon name="external" size={13} />
                  </a>
                </article>
              ))
            ) : (
              <p className="offers-empty">
                No verified vendor product links are available yet.
              </p>
            )}
          </div>
        </section>
        <section className="specs-section">
          <h2>Specs</h2>
          <div className="specs-table">
            <dl>
              {Object.entries(product.specs).map(([key, value]) => (
                <div key={key}>
                  <dt>{key}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
