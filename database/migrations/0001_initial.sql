-- Canonical initial migration. Keep database/schema.sql as a generated snapshot.
begin;

create extension if not exists pgcrypto;

create table if not exists schema_migrations (
  version text primary key,
  applied_at timestamptz not null default now()
);

create table if not exists scraper_vendors (
  vendor_key text primary key,
  display_name text not null,
  lambda_function_name text not null unique,
  enabled boolean not null default true,
  stale_after_days integer not null default 7 check (stale_after_days > 0),
  last_attempt_at timestamptz,
  last_success_at timestamptz,
  last_status text not null default 'never_run' check (last_status in ('never_run', 'running', 'succeeded', 'failed')),
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists scraper_runs (
  run_id uuid primary key default gen_random_uuid(),
  vendor_key text not null references scraper_vendors(vendor_key),
  status text not null check (status in ('queued', 'running', 'succeeded', 'failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  records_scraped integer not null default 0 check (records_scraped >= 0),
  error_message text,
  invocation_source text not null default 'schedule',
  created_at timestamptz not null default now()
);

create index if not exists scraper_runs_vendor_started_idx
  on scraper_runs (vendor_key, started_at desc);

create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  vendor_key text not null references scraper_vendors(vendor_key),
  source_id text not null,
  title text not null,
  url text not null,
  price numeric(14, 2),
  currency char(3),
  available boolean,
  observed_at timestamptz not null,
  last_successful_run_id uuid references scraper_runs(run_id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (vendor_key, source_id)
);

create index if not exists products_vendor_observed_idx
  on products (vendor_key, observed_at desc);

create or replace view public_products as
select
  p.id,
  p.vendor_key as vendor,
  p.title,
  p.url,
  p.price,
  p.currency,
  p.observed_at,
  p.available
from products p
join scraper_vendors v on v.vendor_key = p.vendor_key
where v.enabled
  and v.last_success_at is not null
  and v.last_success_at >= now() - make_interval(days => v.stale_after_days);

insert into schema_migrations (version)
values ('0001_initial')
on conflict (version) do nothing;

commit;
