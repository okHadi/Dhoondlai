# Dhoondlai

Dhoondlai helps people compare PC part prices and availability across stores in Pakistan.

## Architecture

```mermaid
flowchart LR
  Visitor[Visitors] --> Web[Next.js + OpenNext]
  Web --> API[Hono API Worker]
  API --> DB[(Neon Postgres)]
  Scrapers[AWS Lambda scrapers] --> DB
  Web --> Analytics[GA4/GTM + Clarity]
  API --> Axiom[Axiom logs]
```

- `apps/web` — public Next.js site, deployed with OpenNext on Cloudflare Workers.
- `/categories/<category>` is the indexable category namespace; `/products/<slug>` is reserved for individual products.
- `apps/api` — modular Hono CRUD API, deployed on Cloudflare Workers.
- `services/scrapers` — independent Python Lambda package for each vendor.
- `database` — Postgres migrations and freshness-aware public views.
- `packages/contracts` — shared API schemas.
- `infrastructure` — provider ownership and deployment notes.

## Run locally

```bash
pnpm install
pnpm local:services
pnpm scraper:example
pnpm dev
```

- Web: `http://localhost:3200`
- API: `http://localhost:4201`
- Postgres: `localhost:5434`

Local Wrangler uses its Hyperdrive development binding to read the Postgres container. Run a complete scraper import to fill the catalogue.

## Useful commands

- `pnpm typecheck` — TypeScript and Python source checks.
- `pnpm lint` — Workspace checks.
- `pnpm build` — Build the web, API, and scraper artifacts.
- `pnpm check:workers` — Build OpenNext and run Wrangler dry-runs.
- `pnpm scraper:artifact` — Package and invoke a scraper artifact locally.
- `pnpm scraper:live:validate` — Read processor listings without writing any database or run state.
- `pnpm scraper:live:validate:graphics` — Read graphics-card listings without writing any database or run state.
- `pnpm scraper:live:validate:all` — Read every configured category for every vendor.
- `pnpm scraper:normalize` — Resume Gemma name normalization for new local offers.
- `pnpm scraper:normalize:check` — Verify required migrations and zero unresolved offers before deployment.
- `pnpm db:migrate` — Apply migrations to local Postgres.

## Production setup

- Set `DATABASE_URL` on the production API Worker and use `DATABASE_MODE=neon`.
- Set `PUBLIC_WEB_ORIGIN` to the production web origin. The API includes a
  Cloudflare shared rate-limit binding for the public vendor form; change the
  `namespace_id` in `apps/api/wrangler.jsonc` if `1001` is already used in your
  Cloudflare account.
- Set `DATABASE_URL`, `GEMINI_API_KEY`, and optional `ENABLE_LLM_ENRICHMENT=1` directly on each Lambda function. No SSM or Secrets Manager lookup is used.
- Set `NEXT_PUBLIC_GTM_ID` (preferred), `NEXT_PUBLIC_GA4_ID`, `NEXT_PUBLIC_CLARITY_ID`, and the Google Search Console HTML-tag value (`NEXT_PUBLIC_GSC_VERIFICATION`) at the web build. Add the production domain to Search Console and submit `/sitemap.xml`.
- Scrapers are deployed and invoked independently through the manual GitHub Actions workflow with the configured AWS access-key secrets. The deploy step uploads code only, so `DATABASE_URL` and `GEMINI_API_KEY` already configured on each Lambda are preserved. Bootstrap a new function stack with OSLS once before using code-only uploads.
- Validate a new vendor without database writes before you add it to the enabled vendor manifest. Disable a vendor in `scraper_vendors` to quarantine it without deleting its data.
- Keep `ENABLE_LLM_ENRICHMENT=0` until model output has been reviewed for the target vendor; enrichment is bounded and never controls prices, URLs, availability, or publication.
- Apply migrations 0007 and 0008, finish the target-database normalization, and run `pnpm scraper:normalize:check` before deploying the API or scraper code. Do not run a backfill and a scraper for the same vendor at the same time.

## Data freshness

- Each vendor has an independent Lambda and scraper run history.
- A scraper invocation can fetch `all` categories in one atomic vendor snapshot;
  supported categories vary by vendor and are listed in `services/scrapers/vendors.json`.
- An empty Lambda event defaults to the complete configured category snapshot;
  pass a category only for a targeted run.
- A failed or incomplete run preserves the previous snapshot.
- A valid page with zero product links marks the vendor as `Borked` and hides its offers.
- Known vendor links update without another LLM request. Missing links are disabled, not deleted.
- Offers are hidden after seven days without a complete successful run.
- Vendor freshness is shown on the home page.

Scraper deployment and invocation are handled manually through the allowlisted GitHub Actions workflow using AWS access-key secrets.
