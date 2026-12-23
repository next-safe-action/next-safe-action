import type { NeonAuth } from "@neon/auth/next/server";
import type { MiddlewareResult } from "next-safe-action";

// `ReturnType` can't be used here: `getSession` is generic over its fetch options, and it would return `any`.
type SessionResponse = NeonAuth["getSession"] extends () => Promise<infer Response> ? Response : never;

/**
 * The signed in user and their session, as typed by `@neon/auth`.
 */
export type NeonAuthData = NonNullable<SessionResponse["data"]>;

/**
 * The default context shape added by `neonAuth`.
 */
export type NeonAuthContext = {
	auth: NeonAuthData;
};

/**
 * Authorize callback signature for custom authorization logic.
 * Receives the pre-fetched auth data (`null` when signed out), current context, and the `next` function.
 */
export type AuthorizeFn<NC extends object, Ctx extends object = object> = (args: {
	authData: NeonAuthData | null;
	ctx: Ctx;
	next: <C extends object>(opts?: { ctx?: C }) => Promise<MiddlewareResult<any, C>>;
}) => Promise<MiddlewareResult<any, NC>>;

/**
 * Options for `neonAuth` that don't change the context it adds.
 */
export type NeonAuthSessionOpts = {
	/**
	 * Read the session from Neon Auth instead of the signed cookie that caches it (for 5 minutes by default). It costs a
	 * request per action, so keep it for sensitive actions, where a revoked session or a changed role must count at once.
	 */
	disableCookieCache?: boolean;
};

/**
 * Options for `neonAuth` with a custom authorization flow.
 */
export type NeonAuthOpts<NC extends object, Ctx extends object = object> = NeonAuthSessionOpts & {
	authorize: AuthorizeFn<NC, Ctx>;
};
