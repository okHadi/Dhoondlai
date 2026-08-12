import type { Metadata } from "next";
import { SiteFooter } from "../../components/site-footer";
import { SiteHeader } from "../../components/site-header";

export const metadata: Metadata = { title: "About Dhoondlai", description: "Learn what Dhoondlai does and how it helps people compare PC part prices in Pakistan.", alternates: { canonical: "/about" } };
export default function AboutPage() { return <><SiteHeader /><main className="container text-page"><p className="eyebrow">About Dhoondlai</p><h1>A clearer way to compare PC parts in Pakistan.</h1><p className="lede">Dhoondlai brings public listings from Pakistani computer stores into one searchable place, so you can understand your options before visiting a store or placing an order.</p><h2>What we show</h2><p>We show exact product variants, current store offers, availability, warranties when listed, and the last time a source was checked. We link you to the store for the final purchase.</p><h2>What we do not do</h2><p>Dhoondlai does not sell products, take payments, guarantee a store’s inventory, or replace the store’s final checkout price.</p></main><SiteFooter /></>; }
