# Contributing to next-safe-action

Code contributions are very welcome, so if you decide to help improve the library code, thank you! First of all, though, please read the guidelines below.

## Information about the project

This is a monorepo, that uses:

- [pnpm](https://pnpm.io/) as package manager;
- [Turborepo](https://turbo.build/repo) as build system;
- [TypeScript](https://www.typescriptlang.org/) as primary language;
- [Oxlint](https://oxc.rs/docs/guide/usage/linter) as linter (with [oxlint-tsgolint](https://github.com/nicolo-ribaudo/oxlint-tsgolint) for type-aware checking);
- [Oxfmt](https://oxc.rs/docs/guide/usage/formatter) as formatter (with import sorting and Tailwind CSS class sorting);
- [Vitest](https://vitest.dev/) as test framework;
- [tsdown](https://tsdown.dev/) as library bundler;
- [Changesets](https://github.com/changesets/changesets) for versioning and release PR management;
- [Fumadocs](https://fumadocs.vercel.app/) for the documentation website.

Lint and format configuration files are organized as:
- root `.oxlintrc.base.json` as shared Oxlint base config;
- package-level `.oxlintrc.json` files for package-specific Oxlint rules;
- root `.oxfmtrc.json` for shared formatting rules across workspace packages.

### What you need to install

- `git`;
- Node.js LTS version specified in [.node-version](./.node-version). Highly recommended to use [fnm](https://github.com/Schniz/fnm) or [nvm](https://github.com/nvm-sh/nvm) for easy management of Node.js versions;
- a code editor: [VS Code](https://code.visualstudio.com) (or its forks) is the recommended one, as it enables workspace specific [settings](./.vscode/settings.json) and [extensions](./.vscode/extensions.json) to make the development more user-friendly;
- [`pnpm`](https://pnpm.io/installation) as package manager.

### Repository structure

- [`packages/next-safe-action`](./packages/next-safe-action): contains the source code of the library;
- [`packages/adapter-react-hook-form`](./packages/adapter-react-hook-form): contains the source code of the `@next-safe-action/adapter-react-hook-form` adapter for react-hook-form integration;
- [`packages/adapter-tanstack-query`](./packages/adapter-tanstack-query): contains the source code of the `@next-safe-action/adapter-tanstack-query` adapter for TanStack Query mutation integration;
- [`packages/adapter-better-auth`](./packages/adapter-better-auth): contains the source code of the `@next-safe-action/adapter-better-auth` adapter for Better Auth session middleware integration;
- [`packages/codemod`](./packages/codemod): contains the source code of the `@next-safe-action/codemod` CLI that migrates projects to new major versions;
- [`apps/playground`](./apps/playground): contains the source code of the Next.js playground app, which is a basic implementation of the library;
- [`apps/docs`](./apps/docs): contains the source code of the [next-safe-action documentation website](https://next-safe-action.dev), built with Fumadocs (content in `content/docs/`).

## How to contribute

### Getting started

Before opening a pull request, please follow the general rule of **opening an issue or discussion first**, using the [issue templates](https://github.com/next-safe-action/next-safe-action/issues/new/choose), that will guide you through the process. You can avoid opening a new issue or discussion if:

- You're correcting a trivial error, like a typo;
- The issue or discussion for the bug you're fixing/feature you're implementing with the PR is already open.

### Development setup

After forking, cloning the repository and optionally creating a new branch from the base one, you can install the dependencies using `pnpm` in the project root directory:

```sh
pnpm install
```

Then, you can run the `build:lib` command to rebuild all library packages, and then test them in the playground app:

```sh
pnpm run build:lib && pnpm run pg
```

> [!TIP]
> If you see many type errors in the playground app after running the `build:lib` command, try to restart the TS Server of VS Code. This should fix the errors.

If you updated user facing APIs of the library, you're **not required**, but **highly encouraged** to:
- update [the documentation](./apps/docs/content/docs) of the library to reflect the changes you've made.
- write tests for the changes you've made. They should be placed in the appropriate `__tests__` directory for the affected package ([`next-safe-action`](./packages/next-safe-action/src/__tests__), [`adapter-react-hook-form`](./packages/adapter-react-hook-form/src/__tests__), [`adapter-tanstack-query`](./packages/adapter-tanstack-query/src/__tests__), [`adapter-better-auth`](./packages/adapter-better-auth/src/__tests__), or [`codemod`](./packages/codemod/src/__tests__)).
- add a Changeset file using `pnpm run changeset`.

These steps can be done in later stages of the PR too, for instance when a maintainer already approved your code updates.

The documentation site is part of the monorepo, so dependencies are already installed. You can start the Fumadocs development server with:

```sh
pnpm run docs
```

### Useful commands

Before opening a PR, you can run the same checks that CI will run:

| Task | Command |
|---|---|
| Lint all library packages | `pnpm run lint:lib` |
| Test all library packages | `pnpm run test:lib` |
| Format all files | `pnpm run fmt` |
| Check formatting | `pnpm run fmt:check` |

### Committing changes

Once you're done with your code changes, you can finally commit and push them to the remote repository.

There is no enforced commit message format in the repository. Use clear commit messages that describe the change.

For PRs targeting `main` or `beta` that touch package or release-related files, include a Changeset file in your PR:

```sh
pnpm run changeset
```

If you need to keep the PR in the Changesets flow without producing a version bump, create an empty Changeset:

```sh
pnpm run changeset:empty
```

PR CI runs `pnpm run lint:lib`, `pnpm run test:lib`, and `changeset status` against the PR's base branch before merge. The release workflow uses Changesets to create version PRs, and publishes stable releases from `main` and prereleases from `beta`.

### Beta releases

`beta` is a long-lived branch for the next release that needs prereleases. PRs for that release target `beta`, everything else targets `main`. Merging the "Version Packages (beta)" PR publishes to the npm `beta` tag, and `latest` does not move.

For maintainers, one prerelease cycle is:

1. **Start:** fast-forward `beta` to `main`, run `pnpm exec changeset pre enter beta`, and commit `.changeset/pre.json`. The release workflow does nothing on `beta` outside of pre mode.
2. **Develop:** merge PRs into `beta`, and merge `main` into `beta` often. After a stable release on `main`, the `package.json` versions and changelogs conflict: keep the prerelease versions, and keep the changelog entries from both sides.
3. **Finish:** on `beta`, run `pnpm exec changeset pre exit`, restore the stable `next-safe-action` peer range in the adapters (Changesets rewrites it to a prerelease range such as `>=9.0.0-beta.0`), and remove the notes marked `beta-only` (`git grep beta-only -- apps packages`).
4. **Release:** open a PR from `beta` to `main` and merge it with a merge commit, never a squash, so `beta` can be fast-forwarded later. Then merge the "Version Packages" PR on `main`.
5. **Realign:** fast-forward `beta` to `main`.
