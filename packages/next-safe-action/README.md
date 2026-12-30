<p align="center">
  <a href="https://next-safe-action.dev">
    <picture>
      <source media="(max-width: 600px)" srcset="https://raw.githubusercontent.com/next-safe-action/next-safe-action/main/assets/banner-mobile.svg">
      <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/next-safe-action/next-safe-action/main/assets/banner-dark.svg">
      <img src="https://raw.githubusercontent.com/next-safe-action/next-safe-action/main/assets/banner-light.svg" alt="next-safe-action: type safe, validated Server Actions for Next.js" width="100%">
    </picture>
  </a>
</p>

**next-safe-action** adds input validation, middleware, and typed results to Next.js Server Actions. You define an action once, and the types carry through to your React components.

[Documentation](https://next-safe-action.dev) | [Playground](https://github.com/next-safe-action/next-safe-action/tree/main/apps/playground) | [Discussions](https://github.com/next-safe-action/next-safe-action/discussions) | [Changelog](https://github.com/next-safe-action/next-safe-action/releases)

## Quick start

Install the library and a validation library. This example uses Zod.

```bash
npm i next-safe-action zod
```

**1. Create a client.** Middleware runs before each action and adds typed context.

```ts
// src/lib/safe-action.ts
import { createSafeActionClient } from "next-safe-action";
import { getSession } from "@/lib/auth";

export const authClient = createSafeActionClient().use(async ({ next }) => {
  const session = await getSession();
  if (!session) throw new Error("Not signed in");

  return next({ ctx: { userId: session.userId } });
});
```

**2. Define an action.** The code in `action()` runs only when the input is valid.

```ts
// src/app/profile/actions.ts
"use server";

import { z } from "zod";
import { authClient } from "@/lib/safe-action";

export const updateProfile = authClient
  .inputSchema(z.object({ name: z.string().min(2) }))
  .action(async ({ parsedInput, ctx }) => {
    return db.updateUser(ctx.userId, parsedInput);
  });
```

**3. Use it in a component.** The hook gives you the status, the data, and the errors.

```tsx
// src/app/profile/form.tsx
"use client";

import { useAction } from "next-safe-action/hooks";
import { updateProfile } from "./actions";

export function ProfileForm() {
  const { execute, result, isExecuting } = useAction(updateProfile);

  return (
    <form action={(data) => execute({ name: String(data.get("name")) })}>
      <input name="name" />
      <p>{result.validationErrors?.name?._errors?.[0]}</p>
      <button disabled={isExecuting}>Save</button>
    </form>
  );
}
```

## Learn more

| Topic | What it covers |
| --- | --- |
| [Input validation](https://next-safe-action.dev/docs/concepts/input-validation) | Zod, Valibot, ArkType, Yup, and other Standard Schema libraries |
| [Middleware](https://next-safe-action.dev/docs/guides/middleware) | Authentication, logging, and typed context |
| [Error handling](https://next-safe-action.dev/docs/concepts/error-handling) | Validation errors, server errors, and redirects |
| [Hooks](https://next-safe-action.dev/docs/guides/hooks) | Status, callbacks, and async execution |
| [Optimistic updates](https://next-safe-action.dev/docs/guides/optimistic-updates) | Show a change before the server confirms it |
| [Form actions](https://next-safe-action.dev/docs/guides/form-actions) | Stateful and stateless forms |

There are adapters for [React Hook Form](https://next-safe-action.dev/docs/integrations/react-hook-form), [TanStack Query](https://next-safe-action.dev/docs/integrations/tanstack-query), [Better Auth](https://next-safe-action.dev/docs/integrations/better-auth), and [Neon](https://next-safe-action.dev/docs/integrations/neon).

## Requirements

Next.js 14 or later with the App Router, React 18.2 or later, and TypeScript 5 or later. To upgrade from v7, follow the [migration guide](https://next-safe-action.dev/docs/migrations/v7-to-v8).

## Sponsors

<!-- sponsors:start -->
<p align="center">
  <a href="https://github.com/sponsors/TheEdoRan"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/TheEdoRan/sponsors-data/main/generated/labels/sponsor-dark.svg"><img src="https://raw.githubusercontent.com/TheEdoRan/sponsors-data/main/generated/labels/sponsor-light.svg" alt="Sponsors" title="Sponsors"></picture></a><br>
  <a href="https://neon.com"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/TheEdoRan/sponsors-data/main/generated/companies/neon-open-source-treasury-dark.svg"><img src="https://raw.githubusercontent.com/TheEdoRan/sponsors-data/main/generated/companies/neon-open-source-treasury-light.svg" alt="Neon" title="Neon"></picture></a>
</p>
<p align="center">
  <a href="https://github.com/sponsors/TheEdoRan"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/TheEdoRan/sponsors-data/main/generated/labels/supporter-dark.svg"><img src="https://raw.githubusercontent.com/TheEdoRan/sponsors-data/main/generated/labels/supporter-light.svg" alt="Supporters" title="Supporters"></picture></a><br>
  <a href="https://github.com/sponsors/TheEdoRan"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/TheEdoRan/sponsors-data/main/generated/next-safe-action/supporter-dark.svg"><img src="https://raw.githubusercontent.com/TheEdoRan/sponsors-data/main/generated/next-safe-action/supporter-light.svg" alt="Supporters" title="Supporters"></picture></a>
</p>
<p align="center">
  <a href="https://github.com/sponsors/TheEdoRan"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/TheEdoRan/sponsors-data/main/generated/labels/past-dark.svg"><img src="https://raw.githubusercontent.com/TheEdoRan/sponsors-data/main/generated/labels/past-light.svg" alt="Past sponsors" title="Past sponsors"></picture></a><br>
  <a href="https://vercel.com/"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/TheEdoRan/sponsors-data/main/generated/companies/vercel-dark.svg"><img src="https://raw.githubusercontent.com/TheEdoRan/sponsors-data/main/generated/companies/vercel-light.svg" alt="Vercel" title="Vercel"></picture></a><br>
  <a href="https://github.com/sponsors/TheEdoRan"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/TheEdoRan/sponsors-data/main/generated/next-safe-action/past-dark.svg"><img src="https://raw.githubusercontent.com/TheEdoRan/sponsors-data/main/generated/next-safe-action/past-light.svg" alt="Past sponsors" title="Past sponsors"></picture></a>
</p>
<p align="center">
  <a href="https://github.com/sponsors/TheEdoRan"><picture><source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/TheEdoRan/sponsors-data/main/generated/button-dark.svg"><img src="https://raw.githubusercontent.com/TheEdoRan/sponsors-data/main/generated/button-light.svg" alt="Become a sponsor" title="Become a sponsor"></picture></a>
</p>
<!-- sponsors:end -->

## Contributors

<a href="https://github.com/next-safe-action/next-safe-action/graphs/contributors">
  <img src="https://contrib.rocks/image?repo=next-safe-action/next-safe-action" alt="Contributors to next-safe-action">
</a>

<sub>Made with <a href="https://contrib.rocks">contrib.rocks</a>.</sub>

## Contributing

Read the [contributing guide](https://github.com/next-safe-action/next-safe-action/blob/main/CONTRIBUTING.md) before you open a pull request. To report a bug or request a feature, [open an issue](https://github.com/next-safe-action/next-safe-action/issues/new/choose).

## License

[MIT](https://github.com/next-safe-action/next-safe-action/blob/main/LICENSE)
