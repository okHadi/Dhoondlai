# Dhoondlai

New monorepo foundation for the public Dhoondlai platform. This iteration is
deliberately a runnable boilerplate, not a product UI implementation.

## Local start

```bash
pnpm install
pnpm local:services
pnpm scraper:example
pnpm dev
```

The local Postgres container is exposed on `localhost:5434`. The first boot
uses the generated `database/schema.sql` snapshot; `pnpm db:migrate` applies
ordered migration files to an existing volume. The Worker API
uses its in-memory repository unless `DATABASE_MODE=neon` and a compatible
`DATABASE_URL` are supplied. This keeps local Worker execution reliable while
leaving the Neon integration explicit for deployment.

When the schema changes, add an ordered file under `database/migrations/`, run
`pnpm db:schema:generate`, then use `pnpm db:migrate` against an existing local
volume.

The production Worker fails closed unless `DATABASE_MODE=neon` and the
`DATABASE_URL` secret are both configured; it never silently falls back to the
in-memory repository in production.

For source-only validation, run `pnpm check:compose`, `pnpm scraper:example`,
`pnpm scraper:artifact`, `pnpm typecheck`, `pnpm lint`, and `pnpm build`.
`pnpm check:workers` runs the OpenNext transformation and all three Wrangler
dry-runs without deploying.

## Surfaces

| Surface             | Runtime            | Local port | Deployment boundary                         |
| ------------------- | ------------------ | ---------: | ------------------------------------------- |
| `apps/web`          | Next.js + OpenNext |       3100 | Cloudflare Worker (Free)                    |
| `apps/admin`        | React + Vite       |       3101 | Cloudflare static assets (Free)             |
| `apps/api`          | Hono               |       4100 | Cloudflare Worker (Free)                    |
| `services/scrapers` | Python 3.12        |          — | Individual AWS Lambda functions via OSLS v4 |

The individual scraper contract is intentionally small: a handler returns a
run status, vendor key, timestamps, item counts, and bounded errors. Vendor
modules can later add their own selectors and fixtures without sharing failure
state.

## Deferred by design

Product page UI, admin workflows, scraper vendor implementations, production
Neon provisioning, AWS deployment, authentication for protected admin writes,
GA4/Search Console property setup, Axiom credentials, and Clarity consent are
not part of this boilerplate pass.
