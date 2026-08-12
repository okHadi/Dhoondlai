begin;

alter table product_offers
  add column if not exists image_url text;

drop view if exists public_product_catalog;
drop view if exists public_products;

create view public_products as
select
  o.id,
  o.vendor_key as vendor,
  o.title,
  o.url,
  o.image_url,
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

create view public_product_catalog as
select
  p.id,
  p.slug,
  p.title,
  p.brand,
  p.model,
  p.category,
  p.description,
  p.specs,
  (array_agg(o.image_url order by o.price nulls last, o.observed_at desc, o.vendor) filter (where o.image_url is not null))[1] as image_url,
  min(o.price) filter (where o.price is not null and not o.is_call_for_price) as lowest_price,
  max(o.price) filter (where o.price is not null and not o.is_call_for_price) as highest_price,
  'PKR'::char(3) as currency,
  count(o.id)::integer as offer_count,
  case
    when bool_or(o.availability = 'in_stock') then 'in_stock'
    when bool_or(o.availability = 'low_stock') then 'low_stock'
    when bool_or(o.availability = 'backorder') then 'backorder'
    when bool_or(o.availability = 'out_of_stock') then 'out_of_stock'
    when bool_or(o.availability = 'call_for_price') then 'call_for_price'
    else 'unknown'
  end as availability,
  max(o.observed_at) as observed_at
from canonical_products p
join public_products o on o.canonical_product_id = p.id
where not p.is_used
group by p.id;

insert into schema_migrations (version)
values ('0006_product_images')
on conflict (version) do nothing;

commit;
