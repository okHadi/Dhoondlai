import Link from "next/link";
import { productConfig } from "@dhoondlai/product-config";
import { SiteFooter } from "../components/site-footer";
import { SiteHeader } from "../components/site-header";
import { ProductRow } from "../components/product-row";
import { VendorTable } from "../components/vendor-table";
import { StructuredData } from "../components/structured-data";
import { Icon } from "../components/icon";
import { getHome } from "../lib/catalog";
import { formatRelativeDate } from "../lib/format";

export const metadata = {
  title: "Compare PC part prices in Pakistan",
  description: "Find and compare current PC part prices, availability, and store offers across Pakistan.",
  alternates: { canonical: "/" },
};

const categoryIcons: Record<string, "cpu" | "memory" | "hard-drive" | "circuit"> = {
  "graphics-cards": "cpu",
  processors: "cpu",
  memory: "memory",
  storage: "hard-drive",
  motherboards: "circuit",
};

export default async function HomePage() {
  const data = await getHome();
  const siteUrl = productConfig.publicUrl;
  const liveCount = data.vendors.filter((vendor) => !vendor.isStale && vendor.lastStatus === "succeeded").length;
  const categories = ["graphics-cards", "processors", "memory", "storage", "motherboards"].map((key) => data.categories.find((category) => category.key === key)).filter((category): category is NonNullable<typeof category> => Boolean(category));
  const latestObservation = data.latest.reduce<string | null>((latest, product) => !latest || product.observedAt > latest ? product.observedAt : latest, null);
  return <>
    <StructuredData data={{ "@context": "https://schema.org", "@graph": [{ "@type": "Organization", name: "Dhoondlai", url: siteUrl, description: "A Pakistani PC parts price comparison platform." }, { "@type": "WebSite", name: "Dhoondlai", url: siteUrl, potentialAction: { "@type": "SearchAction", target: `${siteUrl}/products?q={search_term_string}`, "query-input": "required name=search_term_string" } }] }} />
    <SiteHeader />
    <main>
      <section className="hero container">
        <div className="hero-copy">
          <h1>Find the best prices on PC parts</h1>
          <p>Live prices, stock, and warranty from every major PC vendor in Pakistan.</p>
          <form className="hero-search" action="/products"><label className="sr-only" htmlFor="hero-search">Search PC parts</label><input id="hero-search" name="q" placeholder="Search GPUs, CPUs, RAM, storage…" /><button type="submit">Search</button></form>
        </div>
        <div className="hero-summary">
          <div className="category-card"><div className="section-kicker"><span>Browse by category</span><Link href="/products" className="text-link">All parts&nbsp; →</Link></div>
          <div className="category-list">{categories.map((category) => <Link className="category-line" href={`/categories/${category.key}`} key={category.key}><Icon name={categoryIcons[category.key] ?? "cpu"} size={16} className="category-icon" /><span>{category.label}</span><span>{category.count.toLocaleString()}</span><Icon name="chevron-right" size={15} /></Link>)}</div></div>
        </div>
      </section>
      <section className="section latest-section"><div className="feed-card"><div className="feed-header"><div className="feed-title"><span aria-hidden="true" />Latest prices</div><div className="feed-updated"><Icon name="refresh" size={14} /><span>{latestObservation ? `updated ${formatRelativeDate(latestObservation)}` : "waiting for data"}</span></div></div><div className="product-list">{data.latest.length ? data.latest.slice(0, 8).map((product) => <ProductRow key={product.id} product={product} />) : <div className="feed-empty">No published prices yet. Data appears after a successful scraper run.</div>}</div></div></section>
      <section id="vendors" className="section"><div className="section-heading vendor-section-head"><div><h2>Vendors</h2><span className="muted">{liveCount} live · {data.vendors.length - liveCount} stale</span></div></div><VendorTable vendors={data.vendors} /></section>
    </main>
    <SiteFooter />
  </>;
}
