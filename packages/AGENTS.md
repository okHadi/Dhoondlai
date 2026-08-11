# Shared packages guide

`packages` contains small cross-surface contracts and configuration only.
`contracts` owns JSON-compatible request/response schemas; `product-config`
owns non-secret product identity; `typescript-config` owns compiler baselines.
Keep product logic, provider clients, credentials, and UI components in their
own application boundary. Add a package only when two or more surfaces have a
real shared contract.
