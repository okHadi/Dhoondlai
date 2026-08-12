begin;

drop view if exists public_product_catalog;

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
values ('0003_catalog_availability')
on conflict (version) do nothing;

commit;
