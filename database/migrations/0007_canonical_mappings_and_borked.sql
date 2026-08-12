begin;

alter table scraper_vendors add column if not exists last_failure_kind text;
alter table scraper_vendors add column if not exists publication_blocked boolean not null default false;

alter table canonical_products add column if not exists canonical_key text;
update canonical_products set canonical_key = slug where canonical_key is null;
alter table canonical_products alter column canonical_key set not null;
create unique index if not exists canonical_products_category_key_idx
  on canonical_products (category, canonical_key);

create table if not exists vendor_offer_mappings (
  vendor_key text not null references scraper_vendors(vendor_key),
  normalized_url text not null,
  vendor_source_id text not null,
  canonical_product_id uuid not null references canonical_products(id),
  original_title text not null,
  title_fingerprint text not null,
  normalization_source text not null check (normalization_source in ('gemma', 'deterministic', 'reviewed')),
  normalization_version text not null,
  confidence numeric(4, 3),
  is_active boolean not null default true,
  last_seen_generation bigint not null default 0,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  primary key (vendor_key, vendor_source_id),
  unique (vendor_key, normalized_url)
);

create index if not exists vendor_offer_mappings_product_idx
  on vendor_offer_mappings (canonical_product_id);

create or replace view public_products as
select
  o.id, o.vendor_key as vendor, o.title, o.url, o.image_url, o.price, o.currency,
  o.observed_at, o.availability, o.warranty, o.canonical_product_id, o.is_call_for_price
from product_offers o
join scraper_vendors v on v.vendor_key = o.vendor_key
where o.is_published
  and v.enabled
  and not v.publication_blocked
  and v.last_success_at is not null
  and v.last_success_at >= now() - make_interval(days => v.stale_after_days);

insert into schema_migrations (version) values ('0007_canonical_mappings_and_borked')
on conflict (version) do nothing;

commit;
