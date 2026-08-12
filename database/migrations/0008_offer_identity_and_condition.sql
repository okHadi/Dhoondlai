begin;

alter table vendor_offer_mappings
  add column if not exists identity_signature text,
  add column if not exists offer_condition text not null default 'unknown'
    check (offer_condition in ('new', 'used', 'refurbished', 'open_box', 'unknown'));

alter table product_offers
  add column if not exists offer_condition text not null default 'unknown'
    check (offer_condition in ('new', 'used', 'refurbished', 'open_box', 'unknown'));

update product_offers set offer_condition = case
  when lower(title) ~ '\m(refurbished|renewed)\M' then 'refurbished'
  when lower(title) ~ '\mopen[ -]?box\M' then 'open_box'
  when lower(title) ~ '\m(used|old)\M' then 'used'
  when lower(title) ~ '\m(new|sealed)\M' or lower(title) like '%box pack%' then 'new'
  else 'unknown'
end;

update vendor_offer_mappings m
set offer_condition = o.offer_condition
from product_offers o
where o.vendor_key=m.vendor_key and o.source_id=m.vendor_source_id;

drop view if exists public_product_catalog;
drop view if exists public_products;

create view public_products as
select
  o.id, o.vendor_key as vendor, o.title, o.url, o.image_url, o.price, o.currency,
  o.observed_at, o.availability, o.offer_condition, o.warranty,
  o.canonical_product_id, o.is_call_for_price
from product_offers o
join scraper_vendors v on v.vendor_key = o.vendor_key
where o.is_published
  and v.enabled
  and not v.publication_blocked
  and v.last_success_at is not null
  and v.last_success_at >= now() - make_interval(days => v.stale_after_days);

create view public_product_catalog as
select
  p.id, p.slug, p.title, p.brand, p.model, p.category, p.description, p.specs,
  (array_agg(o.image_url order by o.price nulls last, o.observed_at desc, o.vendor)
    filter (where o.image_url is not null))[1] as image_url,
  min(o.price) filter (
    where o.price is not null and not o.is_call_for_price
      and o.offer_condition in ('new', 'unknown')
  ) as lowest_price,
  max(o.price) filter (
    where o.price is not null and not o.is_call_for_price
      and o.offer_condition in ('new', 'unknown')
  ) as highest_price,
  'PKR'::char(3) as currency,
  count(o.id)::integer as offer_count,
  case
    when bool_or(o.availability = 'in_stock') filter (where o.offer_condition in ('new', 'unknown')) then 'in_stock'
    when bool_or(o.availability = 'low_stock') filter (where o.offer_condition in ('new', 'unknown')) then 'low_stock'
    when bool_or(o.availability = 'backorder') filter (where o.offer_condition in ('new', 'unknown')) then 'backorder'
    when bool_or(o.availability = 'out_of_stock') filter (where o.offer_condition in ('new', 'unknown')) then 'out_of_stock'
    when bool_or(o.availability = 'call_for_price') filter (where o.offer_condition in ('new', 'unknown')) then 'call_for_price'
    else 'unknown'
  end as availability,
  max(o.observed_at) as observed_at
from canonical_products p
join public_products o on o.canonical_product_id = p.id
where not p.is_used
group by p.id;

insert into schema_migrations (version) values ('0008_offer_identity_and_condition')
on conflict (version) do nothing;

commit;
