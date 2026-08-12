# Infrastructure module guide

`infrastructure` records provider intent, environment names, and ownership
boundaries. It is documentation/configuration for review, not a provisioning
surface in this iteration. Do not add Terraform state, credentials, API
tokens, or deployment mutations without an explicit infrastructure task.

Current ownership is Cloudflare Workers Free for web/API, Neon for production
Postgres, and AWS Lambda via OSLS v4 for independent Python scrapers. GitHub
Actions uses explicitly managed AWS access keys for scraper deployment. Never
let Terraform and OSLS co-own the same Lambda functions.
