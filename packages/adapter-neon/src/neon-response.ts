/**
 * All the methods of the Neon Auth server instance return their failures in `error`, they don't throw them.
 */
export type NeonError = { status: number; statusText: string; message?: string; code?: string };

/**
 * Throws a Neon Auth error, unless it means that the user is signed out. This way an outage goes through
 * `handleServerError` instead of looking like a signed out user. The original SDK error is available as `cause`.
 *
 * The status is not enough to tell them apart: when the auth server can't read the session, it answers with a 500, but
 * the SDK turns it into a 401 with the `session_not_found` code.
 */
export function throwUnlessSignedOut(error: NeonError | null) {
	if (!error || (error.status === 401 && error.code !== "session_not_found")) {
		return;
	}

	throw new Error(
		`Neon Auth request failed: ${error.message || error.statusText} (status ${error.status}, code ${error.code})`,
		{ cause: error }
	);
}
