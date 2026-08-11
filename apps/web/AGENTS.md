# Public web module guide

`apps/web` is the public SEO surface. Keep the initial UI intentionally plain
until product direction is approved. Prefer server components and route-level
metadata; add client components only when browser state is genuinely needed.

Every indexable route should eventually have a canonical URL, useful title and
description, appropriate structured data, and a sitemap/robots decision. Do
not add analytics scripts, product copy, or visual systems by assumption. The
OpenNext/Wrangler configuration is the deployment boundary; never commit
secrets or provision Cloudflare resources from this directory.
