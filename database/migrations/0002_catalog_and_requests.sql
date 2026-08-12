begin;

alter table scraper_vendors
  add column if not exists website_url text,
  add column if not exists listing_count integer not null default 0 check (listing_count >= 0);

alter table scraper_runs
  add column if not exists records_published integer not null default 0 check (records_published >= 0),
  add column if not exists records_rejected integer not null default 0 check (records_rejected >= 0),
  add column if not exists error_details jsonb not null default '[]'::jsonb;

alter table products
  add column if not exists category text,
  add column if not exists brand text,
  add column if not exists model text,
  add column if not exists warranty text,
  add column if not exists availability text not null default 'unknown',
  add column if not exists specs jsonb not null default '{}'::jsonb,
  add column if not exists is_published boolean not null default true,
  add column if not exists price_low numeric(14, 2),
  add column if not exists price_high numeric(14, 2);

create index if not exists products_category_idx on products (category);

create table if not exists canonical_products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  brand text,
  model text,
  category text not null,
  description text,
  specs jsonb not null default '{}'::jsonb,
  is_bundle boolean not null default false,
  is_used boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists product_offers (
  id uuid primary key default gen_random_uuid(),
  canonical_product_id uuid not null references canonical_products(id) on delete cascade,
  vendor_key text not null references scraper_vendors(vendor_key),
  source_id text not null,
  title text not null,
  url text not null,
  price numeric(14, 2),
  currency char(3) not null default 'PKR',
  availability text not null default 'unknown',
  warranty text,
  observed_at timestamptz not null,
  run_id uuid references scraper_runs(run_id),
  is_call_for_price boolean not null default false,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (vendor_key, source_id)
);

create index if not exists product_offers_product_idx
  on product_offers (canonical_product_id, observed_at desc);
create index if not exists product_offers_vendor_idx
  on product_offers (vendor_key, observed_at desc);

create table if not exists product_price_history (
  id bigserial primary key,
  product_offer_id uuid not null references product_offers(id) on delete cascade,
  price numeric(14, 2),
  currency char(3) not null default 'PKR',
  observed_at timestamptz not null,
  unique (product_offer_id, observed_at)
);

create table if not exists vendor_requests (
  id uuid primary key default gen_random_uuid(),
  vendor_name text not null,
  website_url text not null,
  city text not null,
  contact_email text,
  notes text,
  status text not null default 'submitted' check (status in ('submitted', 'reviewing', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

create index if not exists vendor_requests_created_idx on vendor_requests (created_at desc);

create table if not exists llm_enrichment_attempts (
  id uuid primary key default gen_random_uuid(),
  vendor_key text references scraper_vendors(vendor_key),
  model text not null,
  prompt_version text not null,
  input_hash text not null,
  item_count integer not null default 0 check (item_count >= 0),
  input_tokens integer,
  output_tokens integer,
  latency_ms integer,
  status text not null check (status in ('succeeded', 'invalid', 'quota_exhausted', 'failed')),
  fallback_from text,
  created_at timestamptz not null default now()
);

drop view if exists public_products;

create view public_products as
select
  o.id,
  o.vendor_key as vendor,
  o.title,
  o.url,
  o.price,
  o.currency,
  o.observed_at,
  o.availability,
  o.warranty,
  o.canonical_product_id,
  o.is_call_for_price
from product_offers o
join scraper_vendors v on v.vendor_key = o.vendor_key
where o.is_published
  and v.enabled
  and v.last_success_at is not null
  and v.last_success_at >= now() - make_interval(days => v.stale_after_days);

create or replace view public_product_catalog as
select
  p.id,
  p.slug,
  p.title,
  p.brand,
  p.model,
  p.category,
  p.description,
  p.specs,
  min(o.price) filter (where o.price is not null and not o.is_call_for_price) as lowest_price,
  max(o.price) filter (where o.price is not null and not o.is_call_for_price) as highest_price,
  'PKR'::char(3) as currency,
  count(o.id)::integer as offer_count,
  max(o.observed_at) as observed_at
from canonical_products p
join public_products o on o.canonical_product_id = p.id
where not p.is_used
group by p.id;

insert into schema_migrations (version)
values ('0002_catalog_and_requests')
on conflict (version) do nothing;

commit;
