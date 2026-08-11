# Infrastructure intent

| Concern             | Owner                                 | Local stand-in                     | Status               |
| ------------------- | ------------------------------------- | ---------------------------------- | -------------------- |
| Public web          | Cloudflare Worker + OpenNext          | Next dev server                    | scaffolded           |
| CRUD API            | Hono Cloudflare Worker                | Wrangler local + memory repository | scaffolded           |
| Production database | Neon Postgres                         | Docker Postgres on `5434`          | contract/schema only |
| Admin surface       | Cloudflare static assets              | Vite dev server                    | scaffolded           |
| Scrapers            | One AWS Lambda per vendor via OSLS v4 | Python fixture runner              | scaffolded           |
| Backend logs        | stdout + optional Axiom               | terminal JSON                      | scaffolded           |

No provider resource is created by this repository yet. Deployment workflow
files are intentionally dry-run or package-only until environments, domains,
roles, and ownership are approved.
