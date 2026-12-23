import type { NeonAuth } from "@neon/auth/next/server";
import { createAuthServer } from "@neon/auth/server";
import { createSafeActionClient } from "next-safe-action";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

// These tests run the real SDK and replace only the network, because it changes some answers of the auth server.

const { unauthorizedError } = vi.hoisted(() => ({
	unauthorizedError: Object.assign(new Error("NEXT_HTTP_ERROR_FALLBACK;401"), {
		digest: "NEXT_HTTP_ERROR_FALLBACK;401",
	}),
}));

vi.mock("next/navigation", () => ({
	unauthorized: vi.fn(() => {
		throw unauthorizedError;
	}),
}));

import { neonAuth } from "..";
import { neonDataApi } from "../data-api";

const auth = createAuthServer({
	baseUrl: "https://ep-test.neonauth.example.com/neondb/auth",
	cookieSecret: "a-secret-of-at-least-32-characters",
	context: () => ({
		getCookies: () => "__Secure-neon-auth.session_token=token",
		setCookie: () => {},
		getHeader: () => null,
		getOrigin: () => "https://example.com",
		getFramework: () => "nextjs",
	}),
}) as unknown as NeonAuth;

const mockFetch = vi.fn<typeof fetch>();
const handleServerError = vi.fn(() => "Try again later");
const actionClient = createSafeActionClient({ handleServerError });
const sessionAction = actionClient
	.use(neonAuth(auth))
	.action(async ({ ctx }) => ctx.auth.session.expiresAt.toISOString());
const dataAction = actionClient
	.use(neonDataApi(auth, { dataApiUrl: "https://ep-test.apirest.example.com/neondb/rest/v1" }))
	.action(async () => "ran");

beforeEach(() => {
	vi.stubGlobal("fetch", mockFetch);
	vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	mockFetch.mockReset();
	handleServerError.mockClear();
});

const respond = (status: number, statusText: string, body: unknown) =>
	mockFetch.mockImplementation(async () => Response.json(body, { status, statusText }));

test("signed in: the dates of the session are dates", async () => {
	const date = "2026-12-23T10:00:00.000Z";
	respond(200, "OK", {
		user: { id: "user-1", createdAt: date, updatedAt: date },
		session: { id: "session-1", expiresAt: date, createdAt: date, updatedAt: date },
	});

	await expect(sessionAction()).resolves.toEqual({ data: date });
});

test("signed out: both middleware call unauthorized()", async () => {
	respond(200, "OK", null);
	await expect(sessionAction()).rejects.toBe(unauthorizedError);

	respond(401, "Unauthorized", { message: "Unauthorized", code: "UNAUTHORIZED" });
	await expect(sessionAction()).rejects.toBe(unauthorizedError);
	await expect(dataAction()).rejects.toBe(unauthorizedError);

	expect(handleServerError).not.toHaveBeenCalled();
});

// Better Auth answers with this 500 when it can't read the session, and the SDK turns it into a 401.
test.each([
	["session", sessionAction],
	["Data API", dataAction],
])("a failure of the auth server is not a signed out user (%s)", async (_, action) => {
	respond(500, "Internal Server Error", { message: "Failed to get session", code: "FAILED_TO_GET_SESSION" });

	await expect(action()).resolves.toEqual({ serverError: "Try again later" });
});

test.each([
	["session", sessionAction],
	["Data API", dataAction],
])("an unreachable auth server is not a signed out user (%s)", async (_, action) => {
	mockFetch.mockRejectedValue(new TypeError("fetch failed"));

	await expect(action()).resolves.toEqual({ serverError: "Try again later" });
});

test("a successful answer without a token is a failure, not a signed out user", async () => {
	mockFetch.mockImplementation(async () => new Response("<html></html>"));

	await expect(dataAction()).resolves.toEqual({ serverError: "Try again later" });
});
