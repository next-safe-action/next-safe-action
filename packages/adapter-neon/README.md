<div align="center">
  <img src="https://raw.githubusercontent.com/next-safe-action/next-safe-action/main/assets/logo.png" alt="next-safe-action logo" width="36" height="36">
  <a href="https://github.com/next-safe-action/next-safe-action/tree/main/packages/adapter-neon"><h1>adapter-neon</h1></a>
</div>

This adapter offers a way to seamlessly integrate [next-safe-action](https://github.com/next-safe-action/next-safe-action) with [Neon](https://neon.com). It provides two middleware functions:

- `neonAuth()` reads the [Neon Auth](https://neon.com/docs/auth/overview) session, blocks signed out users, and adds the typed `{ user, session }` to the action context.
- `neonDataApi()` adds a [Data API](https://neon.com/docs/data-api/overview) client that runs every query as the signed in user, so Postgres enforces your Row-Level Security policies.

## Requirements

- Node.js >= `20.19`
- Next.js >= `16.0.0`
- next-safe-action >= `8.4.0`
- @neon/auth >= `0.9.0` and < `1.0.0`
- @neon/postgrest-js >= `0.3.0` and < `1.0.0`, only for `neonDataApi()`

## Installation

```sh
npm i next-safe-action @neon/auth @next-safe-action/adapter-neon
```

## Quick start

### 1. Set up Neon Auth

```ts
// src/lib/auth.ts
import { createNeonAuth } from "@neon/auth/next/server";

export const auth = createNeonAuth({
	baseUrl: process.env.NEON_AUTH_BASE_URL!,
	cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET! },
});
```

### 2. Create an authenticated action client

```ts
// src/lib/safe-action.ts
import { neonAuth } from "@next-safe-action/adapter-neon";
import { createSafeActionClient } from "next-safe-action";
import { auth } from "./auth";

export const actionClient = createSafeActionClient();

export const authClient = actionClient.use(neonAuth(auth));
```

### 3. Create a table

The example below writes to a `notes` table with the [Neon serverless driver](https://neon.com/docs/serverless/serverless-driver). Install the driver with `npm i @neondatabase/serverless`, set `DATABASE_URL` to the connection string of your project, and run this in the SQL Editor of the Neon Console:

```sql
CREATE TABLE notes (
	id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
	user_id text NOT NULL,
	title text NOT NULL,
	UNIQUE (user_id, title)
);

ALTER TABLE notes ENABLE ROW LEVEL SECURITY;
```

Without a policy, Row-Level Security blocks the roles that don't own the table, so it's already protected if you enable the Data API later. Connect your actions with the role that created the table, which is the default one of a Neon project. If your app uses a separate role, add a policy for it.

### 4. Use it in your actions

```ts
// src/app/actions.ts
"use server";

import { neon } from "@neondatabase/serverless";
import { z } from "zod";
import { authClient } from "@/lib/safe-action";

const sql = neon(process.env.DATABASE_URL!);

export const createNote = authClient
	.inputSchema(z.object({ title: z.string().min(1) }))
	.action(async ({ parsedInput, ctx }) => {
		// ctx.auth.user and ctx.auth.session are fully typed
		await sql`INSERT INTO notes (title, user_id) VALUES (${parsedInput.title}, ${ctx.auth.user.id})`;
	});
```

When the user is signed out, the middleware calls `unauthorized()` from `next/navigation`, which requires `experimental.authInterrupts: true` in your `next.config.ts` file. When Neon Auth fails, for example during an outage, it throws, and the error goes through `handleServerError`.

## Data API

If your database already has functions in the `public` schema, check them first: as soon as the Data API is enabled, signed in users can call them, because Postgres allows it to every role by default. Revoke `EXECUTE` from `PUBLIC` on the ones that they must not call.

Then install `@neon/postgrest-js` and enable the Data API in the Neon Console, with **Grant public schema access** turned off: that option lets signed in users read and write every table of the `public` schema. If it's already on, enable Row-Level Security on all of them, and revoke the access to functions from `authenticated` too.

The queries run with the `authenticated` role, so give it access to the table, limited to the rows of the signed in user:

```sql
ALTER TABLE notes ALTER COLUMN user_id SET DEFAULT auth.user_id();

CREATE POLICY own_notes ON notes FOR ALL TO authenticated
	USING (auth.user_id() = user_id)
	WITH CHECK (auth.user_id() = user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON notes TO authenticated;
```

Click **Refresh schema cache** on the Data API page of the Console, then generate the types of the database. The first command loads `DATABASE_URL` in your terminal, and needs quotes around the values of the file:

```sh
source .env.local
npx @neondatabase/neon-js gen-types --db-url "$DATABASE_URL" --output src/lib/database.ts
```

Add `neonDataApi()` to a client:

```ts
import { neonDataApi } from "@next-safe-action/adapter-neon/data-api";
import type { Database } from "./database";

export const dataClient = authClient.use(
	neonDataApi<Database>(auth, { dataApiUrl: process.env.NEON_DATA_API_URL! })
);
```

```ts
export const listNotes = dataClient.action(async ({ ctx }) => {
	// Row-Level Security applies: only the notes of the signed in user come back
	const { data, error } = await ctx.dataApi.from("notes").select("id, title");

	if (error) {
		throw new Error("Could not read the notes", { cause: error });
	}

	return data;
});
```

## API reference

### `neonAuth(auth, opts?)`

- `auth`: the Neon Auth server instance (return value of `createNeonAuth()`)
- `opts.disableCookieCache?`: read the session from Neon Auth instead of the cookie that caches it, for 5 minutes by default. Use it for sensitive actions, where a revoked session must count at once
- `opts.authorize?`: a callback that replaces the default flow. It receives `authData` (`{ user, session }`, or `null` when signed out), `ctx` and `next`

```ts
export const verifiedClient = actionClient.use(
	neonAuth(auth, {
		authorize: ({ authData, next }) => {
			if (!authData?.user.emailVerified) {
				unauthorized();
			}
			return next({ ctx: { auth: authData } });
		},
	})
);
```

### `neonDataApi<Database>(auth, opts)`

- `auth`: the Neon Auth server instance
- `opts`: the options of `NeonPostgrestClient`. `dataApiUrl` is required, and so is `options.db.schema` when the `SchemaName` type is not `public`. The token of the user always replaces an `Authorization` header set in `options.global.headers`

Both return a middleware function for the `.use()` method of the safe action client.

## Documentation

For the full guide, which also covers transactions and database errors, visit [next-safe-action.dev/docs/integrations/neon](https://next-safe-action.dev/docs/integrations/neon).

## Preview releases powered by [pkg.pr.new](https://pkg.pr.new)

[![pkg.pr.new](https://pkg.pr.new/badge/next-safe-action/next-safe-action)](https://pkg.pr.new/~/next-safe-action/next-safe-action)

## License

MIT
