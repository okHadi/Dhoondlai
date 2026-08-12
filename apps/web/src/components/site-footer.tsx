import Link from "next/link";

export function SiteFooter() {
  return <footer className="site-footer">
    <div className="container footer-grid">
      <div className="footer-intro">
        <Link className="brand-lockup footer-lockup" href="/"><span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" role="presentation"><circle cx="10" cy="10" r="5.4" fill="none" stroke="currentColor" strokeWidth="2.2"/><path d="m14.2 14.2 5 5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"/></svg></span><span className="brand footer-brand">Dhoondlai</span></Link>
        <p>Compare PC part prices across Pakistani stores.</p>
      </div>
      <div className="footer-navs">
        <nav aria-label="Category navigation"><h3>Categories</h3><Link href="/categories/graphics-cards">Graphics cards</Link><Link href="/categories/processors">Processors</Link><Link href="/categories/memory">Memory</Link><Link href="/categories/storage">Storage</Link></nav>
        <nav aria-label="Platform navigation"><h3>Vendors</h3><Link href="/#vendors">Vendor status</Link><Link href="/request-vendor">Request a vendor</Link></nav>
      </div>
    </div>
    <div className="container footer-bottom"><span>© {new Date().getFullYear()} Dhoondlai</span><span className="footer-currency"><span className="desktop-currency">All prices in </span>PKR</span></div>
  </footer>;
}
