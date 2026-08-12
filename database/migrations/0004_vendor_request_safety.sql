begin;

alter table vendor_requests
  add column if not exists dedupe_key text;

create unique index if not exists vendor_requests_dedupe_key_idx
  on vendor_requests (dedupe_key)
  where dedupe_key is not null;

insert into schema_migrations (version)
values ('0004_vendor_request_safety')
on conflict (version) do nothing;

commit;
