import type { NeonAuth } from "@neon/auth/next/server";
import { injectClientInfo, NeonPostgrestClient } from "@neon/postgrest-js";
import type { DefaultSchemaName, NeonPostgrestClientConstructorOptions } from "@neon/postgrest-js";
import { createMiddleware } from "next-safe-action";
import type { MiddlewareFn } from "next-safe-action";
import { unauthorized } from "next/navigation";
import { throwUnlessSignedOut } from "./neon-response";
import type { NeonError } from "./neon-response";

/**
 * The context shape added by `neonDataApi`.
 */
export type NeonDataApiContext<
	Database = any,
	SchemaName extends string & keyof Database = DefaultSchemaName<Database>,
> = {
	dataApi: NeonPostgrestClient<Database, SchemaName>;
};

/**
 * Creates a next-safe-action middleware that injects a Neon Data API client into the action context, as `ctx.dataApi`.
 *
 * The client sends the JWT of the signed in user with every query, so Postgres applies your Row-Level Security policies
 * to all of them. The middleware calls `unauthorized()` if the user is signed out, and throws if Neon Auth fails.
 *
 * @example
 * ```ts
 * actionClient.use(neonDataApi<Database>(auth, { dataApiUrl: process.env.NEON_DATA_API_URL! }));
 * ```
 */
export function neonDataApi<Database = any, SchemaName extends string & keyof Database = DefaultSchemaName<Database>>(
	auth: Pick<NeonAuth, "token">,
	{ dataApiUrl, options }: NeonPostgrestClientConstructorOptions<SchemaName> & SchemaOption<SchemaName>
): MiddlewareFn<any, any, object, NeonDataApiContext<Database, SchemaName>> {
	return createMiddleware().define(async ({ next }) => {
		// Requested here and not in the fetch function below, because the client catches what its fetch function throws and
		// returns it as the `error` of the query: `unauthorized()` would never reach Next.js.
		const { data, error } = await (auth as TokenApi).token();
		throwUnlessSignedOut(error);

		if (error) {
			unauthorized();
		}

		if (!data?.token) {
			throw new Error("Neon Auth returned no token: check the base URL of your Neon Auth instance");
		}

		const authorization = `Bearer ${data.token}`;
		const baseFetch = options?.global?.fetch ?? fetch;

		// Not `fetchWithToken` of the SDK: it keeps an existing `Authorization` header, for example one from
		// `options.global.headers`, and the policies would then see another identity.
		const fetchAsUser: typeof fetch = (input, init) => {
			const headers = injectClientInfo(init?.headers);
			headers.set("Authorization", authorization);
			return baseFetch(input, { ...init, headers });
		};

		const dataApi = new NeonPostgrestClient<Database, SchemaName>({
			dataApiUrl,
			options: { ...options, global: { ...options?.global, fetch: fetchAsUser } },
		});

		return next({ ctx: { dataApi } });
	});
}

// `SchemaName` alone changes the types and not the request, which would go to the default schema of the endpoint.
type SchemaOption<SchemaName> = [SchemaName] extends ["public"] ? unknown : { options: { db: { schema: SchemaName } } };

// Depending on the installed better-auth version, `@neon/auth` 0.9 can declare `token` as `unknown`.
type TokenApi = { token: () => Promise<{ data: { token: string } | null; error: NeonError | null }> };
