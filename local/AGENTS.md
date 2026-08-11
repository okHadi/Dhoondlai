# Local development guide

`local` owns provider-parity development services only. Docker is intentionally
small: Postgres is exposed on `localhost:5434` and loads the generated
`database/schema.sql` only on first volume creation. Run `pnpm db:migrate` for
ordered migrations on an existing volume; restarting Compose does not apply new
SQL. Application code must use environment contracts, not Docker service names,
so deployed Neon/Cloudflare/AWS adapters remain separate.

Do not start or restart services as part of repository setup. Use `pnpm
local:services` when you explicitly want the local database running, and
`pnpm local:smoke` for the deterministic no-network scraper check.
