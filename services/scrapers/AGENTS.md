# Scrapers module guide

`services/scrapers` owns independent Python 3.12 AWS Lambda handlers. The
vendor boundary is intentional: one vendor’s timeout, parser change, or
deployment failure must not stop another vendor.

Each handler must:

- accept the AWS Lambda `(event, context)` shape;
- return the shared explicit run contract, never `None`;
- keep HTTP, parsing, and persistence behind small injectable interfaces;
- use bounded timeouts and a fixture-backed no-network smoke path;
- create AWS/Neon/Mongo clients lazily inside the handler, never at import time;
- emit bounded operational metadata without page bodies, secrets, or user text.

Runtime credentials such as `DATABASE_URL` and `GEMINI_API_KEY` are configured
directly on each Lambda environment. Do not add SSM or Secrets Manager lookups.
The optional Gemini enrichment stage must never block a deterministic scrape.

OSLS v4 is the AWS-only packaging/deployment CLI. It is not a second owner for
Cloudflare resources, and it must not share ownership with the legacy Terraform
Lambda definitions. Use individual function packaging and a vendor manifest as
the list of deployable units.
Runs acquire a per-vendor generation before fetching. Finalization must verify
that generation so an older overlapping run cannot republish an old snapshot.
Generated Python bytecode must be removed before packaging so Lambda artifacts
contain source and runtime dependencies only.
Use `pnpm smoke:artifact` to package, extract, and invoke the configured
handler from the artifact root without contacting AWS.

Use `pnpm validate:live` only as a bounded, read-only selector/pagination check.
It must never receive `DATABASE_URL`, use a production repository, or enable
LLM enrichment. A failed live validation keeps that vendor disabled.
