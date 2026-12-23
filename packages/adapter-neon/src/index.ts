import type { NeonAuth } from "@neon/auth/next/server";
import { createMiddleware } from "next-safe-action";
import type { MiddlewareFn } from "next-safe-action";
import { unauthorized } from "next/navigation";
import type { NeonAuthContext, NeonAuthData, NeonAuthOpts, NeonAuthSessionOpts } from "./index.types";
import { throwUnlessSignedOut } from "./neon-response";

/**
 * Creates a next-safe-action middleware that integrates with Neon Auth.
 *
 * Default behavior: reads the session via `auth.getSession()`, calls `unauthorized()` if the user is signed out, and
 * injects `{ auth: { user, session } }` into the action context. When Neon Auth can't be reached, or fails, the
 * middleware throws, so the error goes through `handleServerError`.
 *
 * Pass an `authorize` callback to customize the authorization flow. The session is pre-fetched and passed to the
 * callback, so common customizations don't need to re-fetch.
 *
 * Note: `unauthorized()` requires `experimental.authInterrupts: true` in your `next.config.ts` file.
 *
 * @example
 * ```ts
 * // Default: read the session, unauthorized() if signed out
 * actionClient.use(neonAuth(auth));
 *
 * // Sensitive actions: skip the session cookie cache
 * actionClient.use(neonAuth(auth, { disableCookieCache: true }));
 *
 * // Custom: only users with a verified email
 * actionClient.use(neonAuth(auth, {
 *   authorize: ({ authData, next }) => {
 *     if (!authData?.user.emailVerified) {
 *       unauthorized();
 *     }
 *     return next({ ctx: { auth: authData } });
 *   },
 * }));
 * ```
 */
export function neonAuth(
	auth: Pick<NeonAuth, "getSession">,
	opts?: NeonAuthSessionOpts & { authorize?: undefined }
): MiddlewareFn<any, any, object, NeonAuthContext>;
export function neonAuth<NC extends object, Ctx extends object>(
	auth: Pick<NeonAuth, "getSession">,
	opts: NeonAuthOpts<NC, Ctx>
): MiddlewareFn<any, any, Ctx, NC>;
export function neonAuth(
	auth: Pick<NeonAuth, "getSession">,
	opts?: NeonAuthSessionOpts & Partial<NeonAuthOpts<any, any>>
) {
	return createMiddleware().define(async ({ ctx, next }) => {
		const authData = await getAuthData(auth, opts?.disableCookieCache);

		if (opts?.authorize) {
			return opts.authorize({ authData, ctx, next });
		}

		if (!authData) {
			unauthorized();
		}

		return next({ ctx: { auth: authData } });
	});
}

async function getAuthData(
	auth: Pick<NeonAuth, "getSession">,
	disableCookieCache: boolean | undefined
): Promise<NeonAuthData | null> {
	// The SDK skips its cache only when the value is the string "true".
	const { data: response, error } = await (disableCookieCache
		? auth.getSession({ query: { disableCookieCache: "true" } })
		: auth.getSession());
	throwUnlessSignedOut(error);

	// At runtime, the data of a signed out user can also be `{ user: null, session: null }`.
	const data: { [K in keyof NeonAuthData]: NeonAuthData[K] | null } | null = response;

	if (!data?.user || !data.session) {
		return null;
	}

	const { user, session } = data;

	// The SDK declares these fields as dates, but they are ISO strings when the session doesn't come from its cache.
	return {
		user: { ...user, createdAt: new Date(user.createdAt), updatedAt: new Date(user.updatedAt) },
		session: {
			...session,
			expiresAt: new Date(session.expiresAt),
			createdAt: new Date(session.createdAt),
			updatedAt: new Date(session.updatedAt),
		},
	};
}

export type { AuthorizeFn, NeonAuthContext, NeonAuthData, NeonAuthOpts, NeonAuthSessionOpts } from "./index.types";
