#!/usr/bin/env bash
set -euo pipefail

docker compose -f local/compose.yml exec -T postgres sh -eu -c '
  psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
    -c "create table if not exists schema_migrations (version text primary key, applied_at timestamptz not null default now());"

  for migration in /dhoondlai-migrations/*.sql; do
    version="$(basename "$migration" .sql)"
    applied="$(psql -Atq -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
      -v migration="$version" \
      -c "select 1 from schema_migrations where version = :'migration' limit 1;")"

    if [ "$applied" = "1" ]; then
      continue
    fi

    psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -f "$migration"

    recorded="$(psql -Atq -U "$POSTGRES_USER" -d "$POSTGRES_DB" \
      -v migration="$version" \
      -c "select 1 from schema_migrations where version = :'migration' limit 1;")"
    if [ "$recorded" != "1" ]; then
      echo "migration $version did not record itself in schema_migrations" >&2
      exit 1
    fi
  done
'
