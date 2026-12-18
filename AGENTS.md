# AGENTS.md

This file provides guidance to AI coding agents when working with code in this repository.

## Project Overview

next-safe-action is a TypeScript library for type-safe, validated Next.js Server Actions. It provides a chainable client API with middleware, input/output validation (via Standard Schema v1, Zod, Yup, etc.), and React hooks for client-side consumption.

## Monorepo Structure

- **`packages/next-safe-action`**: the core library (source in `src/`, tests in `src/__tests__/`)
- **`packages/adapter-react-hook-form`**: `@next-safe-action/adapter-react-hook-form` adapter for seamless react-hook-form integration
- **`packages/adapter-tanstack-query`**: `@next-safe-action/adapter-tanstack-query` adapter for TanStack Query mutation integration
- **`packages/adapter-better-auth`**: `@next-safe-action/adapter-better-auth` adapter for Better Auth session middleware integration
- **`packages/codemod`**: `@next-safe-action/codemod` CLI (`npx @next-safe-action/codemod v9`) that migrates user projects between major versions
- **`apps/playground`**: Next.js app for manual testing (Tailwind v4, shadcn/ui, Shiki code viewer)
- **`apps/docs`**: Fumadocs documentation site (content in `content/docs/`, MDX)

## Technology Stack

| Category | Technology | Version |
|---|---|---|
| Language | TypeScript (native `tsgo` compiler, no JS API or tsserver) | ~7.1.2 |
| Runtime | Node.js | >=18.18 for the published packages; ^22.18.0, ^24.11.0 or >=26 for development (`.node-version`: 26) |
| Package manager | pnpm (with catalogs) | 12.29.0 |
| Framework | Next.js | ^16.5.2 |
| UI library | React | ^19.3.1 |
| Monorepo orchestration | Turborepo | ^2.11.16 |
| Bundler | tsdown (Rolldown + Oxc) | ^0.23.10 |
| Test framework | Vitest | ^5.1.2 |
| Browser test framework | Playwright (Chromium) | 1.66.0 |
| Formatter | Oxfmt | ^0.83.0 |
| Linter | Oxlint (type-aware, oxlint-tsgolint ^7.1.2000) | 1.98.0 |
| Validation | Zod ^4.6.7, Yup ^1.7.1 (Standard Schema v1) | - |
| CSS framework | Tailwind CSS v4 | ^4.3.5 |
| Component library | shadcn/ui (Radix UI + CVA) | ^4.24.1 |
| Docs framework | Fumadocs (core + UI / MDX) | ^16.20.5 / ^16.1.2 |
| Forms | react-hook-form + @hookform/resolvers | ^7.93.0 / ^7.0.21 |
| Data fetching | TanStack Query (React Query) | ^5.108.7 |
| Versioning | Changesets (CLI, `changesets/action` v2 in the release workflow) | ^3.2.0 |

## Commands

All commands run from the repository root unless noted.

| Task | Command |
|---|---|
| Install dependencies | `pnpm install` |
| Build library | `pnpm run build:lib` |
| Build all libraries | `pnpm run build:lib` |
| Build + start playground | `pnpm run build:lib && pnpm run pg` |
| Start docs dev server | `pnpm run docs` |
| Build docs | `pnpm run build:docs` |
| Lint library | `pnpm run lint:lib` |
| Lint all libraries | `pnpm run lint:lib` |
| Lint docs | `pnpm run lint:docs` |
| Lint playground | `pnpm run lint:pg` |
| Test library | `pnpm run test:lib` |
| Test all libraries | `pnpm run test:lib` |
| Test playground browser flows | `pnpm run test:pg` |
| Run playground E2E without rebuilding | `cd apps/playground && pnpm run test:e2e` |
| Run single test | `cd packages/next-safe-action && npx vitest run ./src/__tests__/<file>.test.ts` |
| Format all files | `pnpm run fmt` |
| Check formatting | `pnpm run fmt:check` |
| Create changeset | `pnpm run changeset` |
| Empty changeset (no bump) | `pnpm run changeset:empty` |

## Code Style

- **Formatter**: Oxfmt, tabs (tabWidth 2), printWidth 120, semicolons, double quotes, trailing commas (es5), import sorting, Tailwind CSS class sorting. Config in `.oxfmtrc.json`.
- **Linter**: Oxlint with type-aware checking via `oxlint-tsgolint`. Shared base config in `.oxlintrc.base.json`, package overrides in per-package `.oxlintrc.json`. Plugins: oxc, eslint, unicorn, typescript, react, react-perf (library packages), plus nextjs (app packages). The React Compiler rule `react/refs` is on in the core package; the few intentional render-time ref reads in the hooks (see the hook architecture notes below) carry line-level `oxlint-disable` comments with a reason, so any new render-time ref access fails lint. The playground only exempts its shadcn-generated files and two request-time Server Components.
- **TypeScript**: strict mode with `noUncheckedIndexedAccess`. Library lint runs `tsc --noEmit && oxlint --type-aware .`. The catalog pins TypeScript with a tilde (`~7.1.2`) because tsdown's dts generator (`rolldown-plugin-dts`, peer `~7.0.0 || ~7.1.0-0`) supports the native compiler one minor line at a time; move to the next minor line only once the plugin's peer range lists it. Keep `oxlint-tsgolint` on the release line that matches the TypeScript minor (7.1.x for TypeScript 7.1).
- Prefer explicit type imports/exports (enforced by Oxlint).
- **CSS**: Tailwind v4 with CSS-first configuration (no tailwind.config file), PostCSS via `@tailwindcss/postcss`.
- **Punctuation**: Never use em dashes. Use commas, colons, or other appropriate punctuation instead.

## Architecture

The library has three entry points: `next-safe-action` (server), `next-safe-action/hooks` (client), and `next-safe-action/routes` (JSON mutation route handlers plus OpenAPI 3.1 generation). The RHF adapter has two: `@next-safe-action/adapter-react-hook-form` and `@next-safe-action/adapter-react-hook-form/hooks`. The TanStack Query adapter has one: `@next-safe-action/adapter-tanstack-query`. The Better Auth adapter has one: `@next-safe-action/adapter-better-auth`. The codemod package has no library entry, only the `next-safe-action-codemod` bin.

**Server-side core:**
- `safe-action-client.ts`: `SafeActionClient` class with chainable methods: `use()` (middleware), `useValidated()` (middleware that runs after input validation), `metadata()`, `inputSchema()`, `bindArgsSchemas()`, `outputSchema()`, `action()`, `stateAction()`
- `action-builder.ts`: core execution engine: runs the middleware stack, validates input/output via Standard Schema, handles errors
- `deep-merge.ts`: dependency-free `deepmerge()` used to merge middleware context objects (inlined from `deepmerge-ts` to keep the package free of runtime dependencies)
- `middleware.ts`: `createMiddleware()` and `createValidatedMiddleware()` for standalone middleware definitions
- `action-definition.ts`: internal `getActionDefinition()` (used by the routes entry, not exported publicly) reads the frozen, read-only `ActionDefinition` that `action()`/`stateAction()` attach to every action under a non-enumerable `Symbol.for` key (so duplicate core copies interoperate). Direct input schemas are retained separately from factories; factories are never executed to build it. Bound actions have no definition.
- `inspectFrameworkError()` (in `next/errors/`, internal): narrow inspector, used by the routes entry, reusing the existing framework parsers for redirects, HTTP access statuses, and other control-flow signals.
- `validation-errors.ts`: error formatting and flattening utilities
- `server-error.ts`: `returnServerError()` for typed, expected server errors that bypass `handleServerError` (digest-encoded to survive `"use cache"` boundaries)
- `utils.ts`: utility constants (`DEFAULT_SERVER_ERROR_MESSAGE`) and helpers
- `standard-schema.ts`: Standard Schema v1 interface definitions and type utilities for schema inference
- `next/errors/`: `FrameworkErrorHandler` class plus `inspectFrameworkError()`. `isNavigationError` mirrors the set that Next.js `unstable_rethrow()` re-throws (without walking `error.cause`): redirect and HTTP access fallback (404/403/401) errors (`redirect.ts`, `http-access-fallback.ts`), React postpone and the PPR `ppr-caught-error` message (`postpone.ts`, still produced by Next 15.x with `experimental.ppr`), and plain digest signals (`BAILOUT_TO_CLIENT_SIDE_RENDERING`, `DYNAMIC_SERVER_USAGE`, `HANGING_PROMISE_REJECTION`, `NEXT_PRERENDER_INTERRUPTED`) in `index.ts`. All of them are re-thrown to the framework with navigation kind `"other"` unless they are redirects or access errors. Every check keeps a comment pointing at the Next.js source it mirrors.

**Client-side hooks:**
- `hooks.ts`: all four client hooks: `useAction`, `useOptimisticAction`, `useStateAction`, and `useOptimisticStateAction`
- `hooks-shared.ts`: base hook logic (`useActionBase`) shared by `useAction` and `useOptimisticAction`, including the `onTransitionStart` seam that lets the optimistic hook dispatch inside the action's transition. The seam is read directly and listed in the callback deps (never mirrored into a ref during render); its only caller passes the stable `useOptimistic` dispatcher. The `startTransition` callback deliberately does not return the promise chain (React would otherwise own it: `isTransitioning` for the whole request, optimistic value pinned to it, rejected requests thrown into the error boundary), and it never re-throws inside `.catch`, since that only produces an unhandled rejection nobody can catch. Errors reach the caller through hook state, the callbacks, and the `executeAsync` rejection.
- `hooks-utils.ts`: shared hook utilities (`getActionStatus`, `getActionShorthandStatusObject`, `useActionCallbacks`)
- `useStateActionInternal` (private, in `hooks.ts`): shared implementation behind `useStateAction` and `useOptimisticStateAction`, wrapping React's `useActionState`. Owns the stateful path's concurrency invariants (FIFO resolver queue, reset generations, ambient-transition double-apply, pending-flag masking, dropping post-`reset` queued dispatches before they reach the server) and exposes them through optional `strategies` seams (`onTransitionStart`, `resolvePrevResult`, `onDispatchSettled`, `onReset`, `suppressCallbacks`). Extend via those seams rather than by copying the hook. `strategies` is read directly and listed in the callback deps, never mirrored into a ref during render, so a caller must pass a stable object (`useOptimisticStateAction` builds it with `useMemo(..., [])`). `onReset` receives the authoritative reset generation: a consumer must never derive its own from rendered state, because two `reset()` calls batched into one event advance the internal counter twice. A raw throw drains and rejects every queued resolver before rethrowing, since React clears its whole action queue when an Action rejects; a throw from a dispatch that a `reset` already made stale returns `{}` instead of rethrowing, so it cannot cancel fresh queued work. A dispatch that a `reset` marked stale *before* it took its turn in the queue never calls the action at all: nothing was sent yet, so the write is skipped (its `executeAsync` promise resolves with `{}`). Only the dispatch already awaiting the server survives a `reset`, because that one cannot be recalled.
- `useOptimisticStateAction` keeps confirmed **domain** state separate from the `SafeActionResult` envelope: the envelope is a discriminated union, so `result.data` is `undefined` on every error branch. Two distinct "last confirmed" values are tracked on purpose, one derived from the committed result (what the user sees, advances only when the queue drains, so payloads can't double-apply) and one advanced at dispatch time (what the server gets as `prevResult`). `ActionDataFitsState` constrains the call site so `Data` must be assignable to `State` unless the action returns nothing, which makes the internal `data -> State` cast sound. Refs are never written during render (an abandoned concurrent render would leak uncommitted state into the next dispatch); the confirmed value is derived purely and the writes happen in a layout effect. An optimistic payload folds only while its dispatch is still pending, which is React's own `useOptimistic` rule: the hook keeps payloads alive across the whole queue because the visible base normally does not advance until the queue drains, so a `currentState` that commits mid-queue would leave the settled payloads folding on top of a base that already carries them. Each payload therefore records its dispatch id, and a mid-queue prop raises a cut to whatever had settled when it arrived. The whole payload model rests on one React behavior that this hook cannot enforce: React withholds the `useActionState` commit until the queue drains, so the base cannot move under the attached payloads except through an urgent update. That assumption is pinned by the `React withholds the committed result until the whole queue drains` canary test; if it ever fails, the settled payloads double-apply through `result` instead of through a prop. Precedence between `currentState` and an action's `data` is answered twice: by arrival for the rendered value, and by write order for `lastServerDataRef`, the base the next queued dispatch sends to the server. Arrival order alone is wrong for the server base, because a payload that commits while an action runs was rendered before that action wrote; ordering settles it with no bookkeeping, since `onDispatchSettled` runs after the layout effect exactly when the payload predates the write, and before it otherwise.
- `prevResult` and bound arguments are untrusted client data: both travel through the browser, and Next.js encrypts only the closure variables of inline actions, not `.bind()` values. The library deliberately does not sign `prevResult` (a signature does not stop the replay of an old state). Docs, JSDoc, playground actions, and the skills repository must never save `prevResult` or a state computed from it, and must check ownership for bound IDs. The full explanation lives in `apps/docs/content/docs/advanced/untrusted-client-data.mdx`.

**Type system:**
- `index.types.ts`: core types with full generic inference for schemas, middleware context, and action results
- `hooks.types.ts`, `utils.types.ts`, `validation-errors.types.ts`: supporting type definitions

**Build & distribution:**
- ESM-only output (`.mjs` + `.d.mts`) via tsdown
- pnpm catalogs in `pnpm-workspace.yaml` centralize shared dependency versions
- Turborepo orchestrates build/test/lint tasks with dependency-aware caching

## Route handlers

The source lives in `packages/next-safe-action/src/routes/` (`index.ts`, `router.ts`, `types.ts`, `http-status.ts`, `openapi.ts`), built as the single `routes` tsdown entry; it imports from the defining core modules, never from `../index`. Actions stay ordinary actions: `createRouter()` returns an immutable router whose `.post()`/`.put()`/`.patch()`/`.delete()` map an action to a path (argument order: action, path, optional config), and the same router feeds `createRouteHandlers(router, options)` and `generateOpenApiDocument(router, options)`. Only routed actions are exposed; there is no global registry. `createRouter({ prefix })` joins the prefix to every route path at add time (the route `/` maps to the prefix itself), and config types are derived from the joined path, so prefix parameters are typed and treated like route parameters. `mergeRouters(...routers)` concatenates the compiled routes into a new unprefixed router with the usual conflict checks; prefixes never nest. Since a prefix with parameters makes `Router<Prefix>` not assignable to `Router`, consumers (`mergeRouters`, `createRouteHandlers`, `generateOpenApiDocument`) accept `Pick<Router, "routes">`. The router reads each action's `getActionDefinition()` and validates every route when it is added (non-actions, bound actions, bind args, bad paths or statuses, duplicate or ambiguous templates, and stateful actions without `stateSchema` throw). Route config types are derived from the action and the path literal: `params` is typed from `{param}` segments, `mapInput` is an optional escape hatch that must return the action input, `stateSchema` is required only for stateful actions, and `serverErrorStatus` receives the action's server error type. Statuses are typed with literal unions derived from the frozen `HttpStatus` constants (`http-status.ts`, exported from the routes entry with the `SuccessStatus` and `ErrorStatus` types), so `HttpStatus.Conflict` and `409` are interchangeable. A route's `Status` type parameter is inferred from `openapi.serverErrorStatuses` and the mapper's return type is `NoInfer<Status>`, so the mapper may only return listed statuses; the inference deliberately runs that way because the mapper's `error` parameter is contextually typed, and reading the list's contextual type would otherwise fix `Status` before the mapper is checked. Runtime status checks stay range-based (2xx without 204/205, 4xx/5xx). Without `mapInput`, the handler builds the input as `{ ...body, ...params }` (empty body becomes `{}`, params are strings, and path params win over body keys because authorization usually looks at the URL; the action's own input schema validates the result, and a non-object body on a parameter route returns 400 `INVALID_INPUT`); for stateful actions the merge happens on the envelope's `input`. The path argument is type checked against the action input: every `{param}` (prefix included) must be a key of the input object that accepts a `string` (use `z.coerce.number()` for numbers), otherwise TypeScript reports an error on the path. With `mapInput` (renamed params, headers, schemas that cannot take strings) there is no merge and no path check. The handler exports only `POST`/`PUT`/`PATCH`/`DELETE` and sends no CORS headers (no `OPTIONS` preflight handling; CORS is deliberately left to Next.js: cross-origin browser callers need `allowedOrigins` plus CORS headers, and the docs recipe shares one origin list between the route file and `headers()` in `next.config.ts`). HTTP input uses bounded JSON reads and explicit origin checks (Origin against `X-Forwarded-Proto`/URL scheme plus `X-Forwarded-Host`/`Host`, since Next.js builds `request.url` from the configured hostname; an `https` origin matches whatever scheme the server sees, because Next.js sets a missing `X-Forwarded-Proto` to `http` behind a TLS-terminating proxy, while an `http` origin never matches an `https` app). `allowedOrigins` entries are normalized to exact origins and partial wildcards throw; the string `"*"` accepts every origin but rejects cross-origin requests that carry cookies, which keeps CSRF protection for cookie sessions; application middleware owns authentication and authorization, and `stateSchema` validation plus `mapInput` run before the action's middleware stack. Sanitized 500 responses report their cause through the optional `onError` callback. Redirect destinations get only their non-ASCII characters percent-encoded, because header values are limited to Latin-1. An action with `throwServerError: true` throws a raw value of any type that the handler cannot recognize, so it becomes a sanitized 500 and `serverErrorStatus` does not run (documented, pinned by a test). The optional `generateOpenApiDocument()` (in `openapi.ts`) converts Standard JSON Schema without executing actions and flattens every schema into `components.schemas` (`$id`/`$schema` dropped, each `$defs` entry becomes a `<name>_<key>` component, local refs rewritten to `#/components/schemas/...`) so viewers such as Scalar and Redoc resolve them; document-relative `#/components/` refs in overrides pass through unchanged. OpenAPI error schema defaults (`serverErrorSchema`, `validationErrorsSchema`) are document options that a route's `openapi` can override. For routes without `mapInput`, path parameter schemas come from the input JSON Schema `properties[param]` (component `<operationId>_Param_<name>`, required path parameter) and the request body schema is the input schema minus those properties (no `requestBody` when nothing remains and the action is not stateful); routes with `mapInput` still need explicit `requestBodySchema` and `parameters`. `requestBodyRequired` defaults to "some non-parameter property is required", and `parameters` overrides are typed and checked against the path template. `securitySchemes` and `security` (document options, with `openapi.security` replacing the default per route) are copied into the document after a check that every named scheme exists; they only document authentication, which stays in middleware. Header parameters named `Authorization`, `Accept`, or `Content-Type` throw, because OpenAPI tells tools to ignore them. Production route and hook canaries live in `apps/playground/e2e/routes.spec.ts` and run in `pnpm run test:pg`.

## Codemod

`packages/codemod` ships the `next-safe-action-codemod` bin (`npx @next-safe-action/codemod v9 [paths...] [--dry] [--print] [--force] [--json]`). Its only runtime dependency is `ts-morph`, pinned exactly because it bundles its own TypeScript compiler API (the codemod must not depend on the user's or the repo's `typescript`, which may be TypeScript 7 with no JS API). `rules.ts` is the single source of truth (rule ids `V9-01`..`V9-04`, the type rename table, the client chain methods, the minimum versions, docs anchors), and `drift.test.ts` checks it against the core source, manifests, and the migration guide, so a core API change that the codemod should know about fails the codemod tests. It accepts the prerelease peer range that `changeset version` writes into the adapters (`>=9.0.0-beta.0`) only while the core version is a v9 prerelease, so a stable release cannot ship with it. The V9-04 checks accept next-safe-action v9 prereleases, and suggested install commands use the dist-tag of the codemod's own version (`DIST_TAG`), since `latest` is still v8 during the beta. `transform.ts` analyzes each file on an unmodified program and returns text edits plus "explained" ranges; nothing is renamed through the language service. `run.ts` analyzes every file of every tsconfig group before it writes any, so a group never sees another group's rewritten files (a real run matches `--dry`), and a file whose analysis throws lands in `skipped` without stopping or half-writing the run. `files.ts` lists files with `git ls-files` inside git (only `node_modules`, `.git`, `.next`, `.turbo` are always skipped, since `out`/`build`/`dist`/`coverage` can be source directories) and walks the tree otherwise (those four skipped too); symlinks are never followed or written, including a symlink passed as a path. `.schema()` is rewritten only when the chain root resolves (through imports, re-exports, `export *`, path aliases, namespaces, default exports) to `createSafeActionClient()` from `next-safe-action` or to a declaration typed `SafeActionClient`, or when the installed core proves the receiver type; anything undecided becomes a manual item. A final regex scan reports every leftover removed name, `stateful-hooks` specifier, or `.schema(`/`.schema<`/`["schema"](` that the AST pass neither rewrote nor proved unrelated, so nothing is skipped silently. Tests are fixture based (`src/__tests__/fixtures/<case>/{input,expected,report.json}`, ignored by Oxfmt and Oxlint), and the CLI tests spawn `dist/cli.mjs`, so the package `test` script builds first.

## Testing

- Framework: Vitest
- Runtime test files follow `feature-name.test.ts` naming convention (`.test.tsx` for hook tests)
- Type tests in `src/__tests__/types/` follow `feature-name.test-d.ts` naming convention (Vitest `typecheck` mode)
- Add regression tests for behavioral or API changes

## Dependency Policy

**Never add entries to `minimumReleaseAgeExclude` in `pnpm-workspace.yaml` without the maintainer's explicit approval. Outside an approved, expiring entry, this key must stay absent from the file.**

`pnpm-workspace.yaml` sets `minimumReleaseAge: 1440` (24 hours), so a freshly published version cannot be installed until it has been on the registry for a full day. The setting is explicit on purpose: pnpm 12's built-in 1440-minute default is non-strict, and `pnpm update` resolved versions younger than the cooldown under it. Set explicitly, it is strict: resolution fails instead of falling back, and `pnpm install` rejects a lockfile that holds a version inside the cooldown. This is the repository's main defense against a compromised release: most malicious npm publishes are detected and unpublished within hours. `minimumReleaseAgeExclude` opts specific versions out of that cooldown and defeats the protection, which is why agents must never add it on their own, not even "just this once". Only the maintainer can approve an entry, and an approved entry lists exact versions only, carries a comment with the time it expires, and is removed as soon as those versions are 24 hours old.

Rules when updating dependencies:

- Never pass an exact version that is younger than 24 hours to `pnpm add` or `pnpm update` (for example `pnpm add foo@1.2.3`). pnpm 12 treats an explicit version as an approval and writes it to `minimumReleaseAgeExclude` without asking, even in a non-interactive run. Pass a range instead, and check `pnpm-workspace.yaml` after every dependency command: remove any `minimumReleaseAgeExclude` key that appears.

- If a version range cannot resolve because every matching version is younger than 24 hours, **lower the range** to the newest version that is at least 24 hours old (for example `^13.1.0` becomes `^13.0.0`). Do not add an exclude entry, and do not disable or lower `minimumReleaseAge`.
- Prefer a slightly older, proven version over the newest release. Being one patch behind for a day is the intended trade-off.
- Never pass `--ignore-scripts=false`, and never widen `allowBuilds` without an explicit request. Packages outside `allowBuilds` must not run install scripts.
- `permissions` in `pnpm-workspace.yaml` lists the dependencies whose agent skills pnpm links into `.agents/skills` and `.claude/skills` (currently only `tsdown`; the links are git-ignored). Read a skill before approving it with `pnpm approve <pkg>`, and never use `pnpm approve --all`.
- Keep every dependency resolved from the npm registry. Do not introduce git or direct tarball resolutions, `overrides`, or `patchedDependencies` as a workaround for a blocked version.
- After a dependency update, run `pnpm audit` and confirm the update does not introduce new advisories.

## Changesets

PRs targeting `main` or `beta` that touch package files should include a changeset. CI checks for this via `changeset status` against the PR's base branch.

Stable releases are published from `main`, and prereleases from the long-lived `beta` branch, which uses Changesets pre mode (npm tag `beta`). Both use `.github/workflows/release.yml`, because npm trusted publishing is bound to that file name. Its `Check the release channel` step skips the release on `beta` when `.changeset/pre.json` is not in `pre` mode, and fails on `main` when it is. The full cycle, including the steps before a stable release, is in the "Beta releases" section of `CONTRIBUTING.md`. Docs notes that apply only during a beta carry a `beta-only` comment.

## Keeping This File Up to Date

When making changes to the codebase that affect information documented in this file, update the relevant sections of this file as part of the same change. Examples of changes that require an update:

- Adding, removing, or renaming packages or apps in the monorepo
- Bumping dependency versions in `pnpm-workspace.yaml` catalogs or root `package.json`
- Adding or removing source files, entry points, or exports in any package
- Changing build, test, lint, or format commands or tooling
- Modifying code style rules, linter config, or formatter config
- Altering the architecture (new hooks, middleware patterns, error handlers, etc.)

Do not wait for a separate follow-up: include the update in the same commit as the code change.
