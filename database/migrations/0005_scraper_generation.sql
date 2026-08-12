begin;

alter table scraper_vendors
  add column if not exists scrape_generation bigint not null default 0 check (scrape_generation >= 0);

alter table scraper_runs
  add column if not exists generation bigint not null default 0 check (generation >= 0);

create index if not exists scraper_runs_vendor_generation_idx
  on scraper_runs (vendor_key, generation desc);

insert into schema_migrations (version)
values ('0005_scraper_generation')
on conflict (version) do nothing;

commit;
