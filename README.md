# Dhoondlai

Dhoondlai helps people compare PC part prices and availability across vendors
in Pakistan. It collects product data from vendor websites, keeps it fresh,
and presents the results in one searchable platform.

## Architecture

```mermaid
flowchart LR
  V[Visitors] --> W[Next.js web]
  A[React admin] --> API[Hono API]
  W --> API
  S[AWS Lambda scrapers] --> DB[(Neon Postgres)]
  API --> DB
```

- `apps/web` — Next.js with OpenNext on Cloudflare Workers; public SEO surface.
- `apps/admin` — React/Vite operational dashboard on Cloudflare static assets.
- `apps/api` — Hono CRUD API on Cloudflare Workers.
- `services/scrapers` — Python 3.12 Lambda functions, one function per vendor.
- `database` — Postgres migrations, product data, scraper runs, and freshness.
- `packages/contracts` — Shared request and response schemas.

## Run locally

```bash
pnpm install
pnpm local:services
pnpm scraper:example
pnpm dev
```

- Web: `http://localhost:3100`
- Admin: `http://localhost:3101`
- API: `http://localhost:4100`
- Local Postgres: `localhost:5434`

The local Worker API uses an in-memory repository by default. Set
`DATABASE_MODE=neon` and `DATABASE_URL` when you want to use Neon.

## Useful commands

- `pnpm typecheck` — TypeScript and Python checks.
- `pnpm lint` — Workspace lint checks.
- `pnpm build` — Build web, admin, API, and scraper artifacts.
- `pnpm check:workers` — OpenNext build and Cloudflare dry-runs.
- `pnpm scraper:artifact` — Package and invoke a Lambda artifact locally.
- `pnpm db:migrate` — Apply migrations to an existing local Postgres volume.

## Data freshness

- Each vendor has an independent scraper status and run history.
- Public product data is shown only while the vendor has a successful run
  within its freshness window, currently seven days.
- Check scraper health at `GET /v1/scrapers/status`.

Scrapers are added independently so a broken vendor does not stop the rest of
the platform.
