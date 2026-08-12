import type { Metadata } from "next";
import { SiteFooter } from "../../components/site-footer";
import { SiteHeader } from "../../components/site-header";
export const metadata: Metadata = { title: "Terms", description: "Dhoondlai terms of use.", alternates: { canonical: "/terms" } };
export default function TermsPage() { return <><SiteHeader /><main className="container text-page"><p className="eyebrow">Terms</p><h1>Using Dhoondlai</h1><p className="lede">Dhoondlai is a free price-comparison service for information and discovery.</p><h2>Prices and stock</h2><p>Prices, availability, warranties, and delivery details can change at any time. Check the vendor page before buying.</p><h2>External links</h2><p>Purchases and support happen on vendor websites. Dhoondlai is not responsible for vendor transactions, fulfilment, or policies.</p><h2>Service changes</h2><p>We may change, remove, or correct catalogue data and site features as sources change.</p></main><SiteFooter /></>; }
