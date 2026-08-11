# Database module guide

`database/migrations` owns the canonical Postgres history shared by local
Postgres and Neon. Keep migrations additive, transactional, and review them
with the API repository that consumes them. `database/schema.sql` is a generated
first-boot snapshot; do not edit it as a second source of truth. Run
`pnpm db:schema:generate` after adding a migration, and `pnpm db:migrate` to
apply ordered migrations to an existing local volume. Each migration must
insert its own version into `schema_migrations` before committing so the
database change and ledger entry are atomic.

Scraper status is first-class operational data: an unsuccessful vendor run must
not silently make old products look current. The API should join product reads
to the vendor freshness policy before exposing aggregates.

This directory describes schema ownership only. It does not contain Neon
credentials, provisioning scripts, or application-specific database clients.
