# Admin module guide

`apps/admin` is a separate React/Vite operational surface. Keep it plain and
functional until the UI direction is approved. It is a static Cloudflare
asset boundary, not the public SEO app. Do not add Firebase authentication or
write actions by assumption; future admin access control must be designed with
the API write boundary. Keep analytics disabled until the consent and event
plan is approved.
