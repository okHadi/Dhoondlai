import type { Metadata } from "next";
import { SiteHeader } from "../../components/site-header";

export const metadata: Metadata = { title: "Request a vendor", description: "Suggest a Pakistani PC parts store for Dhoondlai to review and add.", alternates: { canonical: "/request-vendor" } };

export default async function RequestVendorPage({ searchParams }: { searchParams?: Promise<Record<string, string | string[] | undefined>> }) {
  const params = searchParams ? await searchParams : {};
  const sent = params.sent === "1";
  const error = params.error === "1";
  return <><SiteHeader mobileTitle="Request a vendor" /><main className="request-page">
    {sent ? <div className="success-message" role="status">Thanks — we’ll review the store details.</div> : null}{error ? <div className="error-message" role="alert">We could not send that request right now. Try again in a moment.</div> : null}
    <div className="request-layout"><section className="request-intro"><h1>Request a vendor</h1><p>Know a PC store missing from Dhoondlai? Send the details and we&apos;ll set up price tracking.</p><div className="request-steps"><div className="request-step"><span>01</span><span>Submit store details</span></div><div className="request-step"><span>02</span><span>We review the site</span></div><div className="request-step"><span>03</span><span>Scraper goes live</span></div><div className="request-step"><span>04</span><span>Prices appear</span></div></div></section>
      <form className="request-form-card" action="/api/vendor-request" method="post"><label>Vendor name<input name="vendorName" required maxLength={120} placeholder="Store name" /></label><label>Website<input name="websiteUrl" type="url" required placeholder="https://www.example.com" /></label><label>City<select name="city" required defaultValue=""><option value="" disabled>City</option><option>Lahore</option><option>Karachi</option><option>Islamabad</option><option>Rawalpindi</option><option>Peshawar</option><option>Other</option></select></label><label>Contact email (optional)<input name="contactEmail" type="email" placeholder="you@example.com" /></label><label>Notes (optional)<textarea name="notes" rows={4} maxLength={1000} placeholder="Anything else we should know?" /></label><div className="request-submit-row"><button className="button" type="submit">Submit request</button><span>Reviewed within a week</span></div></form>
    </div>
  </main></>;
}
