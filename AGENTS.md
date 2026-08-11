# Dhoondlai repository guide

Dhoondlai is a new monorepo. The sibling directories in the parent workspace
are legacy references and are not runtime dependencies of this repository.

## Boundaries

- `apps/web` is the public, SEO-first Next.js application deployed with
  OpenNext on Cloudflare Workers. Keep server-rendered metadata, canonical
  URLs, robots, sitemap, and structured-data decisions here.
- `apps/admin` is a separate React/Vite staff surface deployed as static
  Cloudflare assets. It is a plain operational shell until the product/UI
  direction is approved.
- `apps/api` is the public Hono CRUD Worker. Keep HTTP registration in routes,
  request translation in controllers, use cases in services, SQL/provider
  calls in repositories, and provider clients in integrations. Do not add
  authentication to public read endpoints in this scaffold.
- `services/scrapers` contains independent Python 3.12 Lambda handlers. Each
  vendor must remain deployable and observable independently; one failing site
  must not stop another vendor.
- `packages/contracts` owns cross-surface request/response contracts.
- `packages/product-config` owns non-secret product and deployment identity.
- `packages/typescript-config` owns strict compiler baselines.
- `database/migrations` owns the canonical SQL history. `database/schema.sql`
  is a generated snapshot used only for first-boot Postgres initialization.
- `local` owns provider-free development services. It must not make application
  code depend on Docker-specific hostnames in production.
- `infrastructure` records provider intent and deployment ownership. It does
  not provision or mutate hosted resources in this scaffold.

There is no test harness in this boilerplate unless a later task explicitly
requests one. The deterministic scraper CLI and source/build checks are the
local acceptance surface for now.

## Current decisions

- Cloudflare Workers Free is the intended runtime for the web and CRUD API.
  Scrapers run on AWS Lambda, one function boundary per vendor.
- Neon is the production Postgres provider. The API uses an edge-compatible
  Neon adapter when `DATABASE_URL` is configured and a deterministic in-memory
  repository for local Worker development. `database/migrations` is the
  canonical SQL history; local Postgres runs its generated first-boot snapshot
  and the migration runner for existing volumes. Do not pretend a Worker can
  open a normal TCP connection to local Postgres.
- Axiom export is optional and best-effort. Logs contain bounded operational
  metadata only: never tokens, request bodies, scraper content, user text, or
  credentials.
- Analytics belongs in the web/admin integration boundary (GA4/GTM and Clarity
  later). Do not enable trackers or collect consented user data before the
  measurement plan is approved.
- Do not copy Firebase auth, Tashreeh UI, legacy PC-price routes, or old
  Terraform state into this repository.

## Planning and review loop

1. State the product question, audience, surfaces, scope, and acceptance
   criteria before implementation.
2. Consult GPT-5.6 Sol on signed-in ChatGPT.com with the visible effort control
   set to `Pro` (5/5). Never click `Answer now`; let Sol finish naturally.
   Share only the relevant repository excerpts, constraints, diffs, and logs.
3. Record the approved plan in the task conversation before broad edits.
4. Keep the main executor responsible for central edits. Use bounded workers
   only for independent read-only audits or isolated worktree changes.
5. After implementation, send the affected diff/excerpts and validation output
   back to Sol at `Pro` for a technical audit covering correctness, scope,
   modularity, security, deployment, and documentation.
6. Run only the narrow lint, typecheck, build, configuration, and local scraper
   checks required by the changed boundaries. Do not start/restart servers or a
   browser as part of repository setup.
7. Fix audit findings, rerun the relevant checks, and only then declare the
   scaffold complete. Do not commit, push, provision, or deploy unless asked.

## Commands

- `pnpm install` installs the workspace.
- `pnpm local:services` starts local Postgres on port `5434`.
- `pnpm local:smoke` runs the no-network example scraper; `pnpm
scraper:artifact` also imports the generated Lambda artifact locally.
- `pnpm check:compose` validates Docker Compose without starting it.
- `pnpm check:workers` builds OpenNext/admin assets and performs web/admin/API
  Wrangler dry-runs.
- `pnpm db:up`, `pnpm db:migrate`, and `pnpm db:down` manage local Postgres
  explicitly when you choose to run it. `db:migrate` applies ordered
  migrations to an existing volume; Compose init scripts alone do not do that.
- `pnpm db:schema:generate` regenerates the first-boot snapshot from the
  migration history.
- `pnpm dev` starts web on `3100`, admin on `3101`, and API on `4100`.
- `pnpm local` starts Postgres and then the three development watchers.
- `pnpm lint`, `pnpm typecheck`, and `pnpm build` validate the workspace.

Read this guide and the applicable nested `AGENTS.md` before changing a
module. A nested guide adds detail for its subtree but cannot contradict this
root guide.
