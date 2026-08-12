import Link from "next/link";
import { Icon } from "./icon";

export function SiteHeader({ mobileTitle, mobileMeta }: { mobileTitle?: string; mobileMeta?: string } = {}) {
  return (
    <header className="site-header">
      <div className="container header-inner">
        {mobileTitle ? <div className="request-mobile-header"><Link href="/" aria-label="Back to home"><Icon name="arrow-left" size={20} /></Link><span>{mobileTitle}</span>{mobileMeta ? <small>{mobileMeta}</small> : null}</div> : null}
        <div className="header-left">
          <Link className="brand-lockup" href="/" aria-label="Dhoondlai home">
            <span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" role="presentation"><circle cx="10" cy="10" r="5.4" fill="none" stroke="currentColor" strokeWidth="2.2"/><path d="m14.2 14.2 5 5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"/></svg></span>
            <span className="brand">Dhoondlai</span>
          </Link>
        </div>
        <nav className="main-nav" aria-label="Main navigation">
          <Link href="/products">Browse parts</Link>
          <Link href="/#vendors">Vendors</Link>
          <Link href="/request-vendor">Request a vendor</Link>
        </nav>
        <details className="mobile-menu">
          <summary aria-label="Open menu"><span aria-hidden="true">☰</span></summary>
          <nav aria-label="Mobile navigation">
            <Link href="/products">Browse parts</Link>
            <Link href="/#vendors">Vendors</Link>
            <Link href="/request-vendor">Request a vendor</Link>
          </nav>
        </details>
      </div>
    </header>
  );
}
