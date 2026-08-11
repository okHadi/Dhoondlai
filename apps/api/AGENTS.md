# API module guide

`apps/api` is the Hono CRUD Worker. Keep the Express-style responsibility
boundaries even though the runtime is a Worker:

```text
routes -> controllers -> services -> repositories
                         \-> integrations (Neon, Axiom)
middlewares wrap the request pipeline
```

Routes register paths and methods only. Controllers translate HTTP input and
format the response envelope. Services own use cases and business decisions.
Repositories own SQL or deterministic local storage. Provider integrations
must not leak into controllers. If a controller becomes large, split it into a
focused folder under its module rather than adding unrelated helpers.

Public read endpoints have no authentication in this scaffold. A future admin
write boundary must be designed and authorized separately before write routes
are exposed. Never log request bodies, credentials, scraper content, or user
text. Axiom delivery is best-effort and must never change the API response.
