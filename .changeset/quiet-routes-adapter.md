---
"next-safe-action": minor
---

Add built-in route handlers at `next-safe-action/routes`: a typed router (with optional path prefixes and `mergeRouters()` for subrouters) that maps ordinary actions to JSON mutation endpoints (action first, then path), with automatic, type-checked merging of path parameters into the action input (path wins over the body, `mapInput` stays as an escape hatch), with stateful action envelopes, bounded request bodies, origin checks (with `allowedOrigins` as a list or `"*"`), and an `onError` reporting callback. The same entry point provides optional OpenAPI 3.1 generation with `generateOpenApiDocument()`, with path parameters derived from the input schema, plus `requestBodyRequired` and typed `parameters` overrides. Route statuses are typed with literal unions, `HttpStatus` provides named status codes, and TypeScript checks that `serverErrorStatus` returns only the statuses listed in `openapi.serverErrorStatuses`.
