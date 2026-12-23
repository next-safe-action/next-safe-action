import type { NeonAuth } from "@neon/auth/next/server";
import { createSafeActionClient } from "next-safe-action";
import { beforeEach, describe, expect, test, vi } from "vitest";

// ─── Module mocks (hoisted by vitest) ────────────────────────────────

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

// ─── Test helpers ────────────────────────────────────────────────────

const date = new Date("2026-12-23T10:00:00.000Z");

const user = {
	id: "user-1",
	name: "Test User",
	email: "test@example.com",
	emailVerified: true,
	image: null,
	createdAt: date,
	updatedAt: date,
};
const session = {
	id: "session-1",
	userId: "user-1",
	token: "tok-abc",
	expiresAt: date,
	createdAt: date,
	updatedAt: date,
};
const authData = { user, session };

const outage = {
	message: "Unable to connect to authentication server",
	status: 502,
	statusText: "Bad Gateway",
	code: "NETWORK_ERROR",
};

function createMockAuth(response: { data: unknown; error: unknown }) {
	const getSession = vi.fn().mockResolvedValue(response);
	return { auth: { getSession } as unknown as NeonAuth, getSession };
}

const signedIn = () => createMockAuth({ data: authData, error: null });

function createMockNext() {
	return vi.fn().mockImplementation((opts?: { ctx?: object }) => Promise.resolve({ success: true, ctx: opts?.ctx }));
}

const baseMiddlewareArgs = {
	clientInput: undefined as unknown,
	bindArgsClientInputs: [] as unknown[],
	metadata: {},
	ctx: {},
};

beforeEach(() => {
	vi.clearAllMocks();
});

// ─── Default flow ────────────────────────────────────────────────────

describe("default flow (no authorize callback)", () => {
	test("session exists: calls next with user and session in ctx.auth", async () => {
		const { auth, getSession } = signedIn();
		const next = createMockNext();

		await neonAuth(auth)({ ...baseMiddlewareArgs, next });

		expect(getSession).toHaveBeenCalledExactlyOnceWith();
		expect(next).toHaveBeenCalledExactlyOnceWith({ ctx: { auth: authData } });
	});

	test.each([
		["null data", { data: null, error: null }],
		["null user and session", { data: { user: null, session: null }, error: null }],
		["a 401 error", { data: null, error: { message: "Unauthorized", status: 401, statusText: "Unauthorized" } }],
	])("signed out (%s): calls unauthorized() and does not call next", async (_, response) => {
		const { auth } = createMockAuth(response);
		const next = createMockNext();

		await expect(neonAuth(auth)({ ...baseMiddlewareArgs, next })).rejects.toBe(unauthorizedError);

		expect(next).not.toHaveBeenCalled();
	});

	test("turns the ISO strings of an uncached session into dates", async () => {
		const { auth } = createMockAuth({ data: JSON.parse(JSON.stringify(authData)), error: null });
		const next = createMockNext();

		await neonAuth(auth)({ ...baseMiddlewareArgs, next });

		expect(next).toHaveBeenCalledWith({ ctx: { auth: authData } });
	});

	test("keeps fields that the SDK does not declare", async () => {
		const { auth } = createMockAuth({ data: { user: { ...user, role: "admin" }, session }, error: null });
		const next = createMockNext();

		await neonAuth(auth)({ ...baseMiddlewareArgs, next });

		expect(next.mock.calls[0]?.[0].ctx.auth.user.role).toBe("admin");
	});
});

// ─── Cookie cache ────────────────────────────────────────────────────

describe("disableCookieCache", () => {
	test('sends the string "true", the only value that the SDK compares with', async () => {
		const { auth, getSession } = signedIn();

		await neonAuth(auth, { disableCookieCache: true })({ ...baseMiddlewareArgs, next: createMockNext() });

		expect(getSession).toHaveBeenCalledExactlyOnceWith({ query: { disableCookieCache: "true" } });
	});

	test("false keeps the cache", async () => {
		const { auth, getSession } = signedIn();

		await neonAuth(auth, { disableCookieCache: false })({ ...baseMiddlewareArgs, next: createMockNext() });

		expect(getSession).toHaveBeenCalledExactlyOnceWith();
	});

	test("works together with authorize", async () => {
		const { auth, getSession } = signedIn();
		const next = createMockNext();

		await neonAuth(auth, {
			disableCookieCache: true,
			authorize: ({ next: n }) => n({ ctx: { custom: true } }),
		})({ ...baseMiddlewareArgs, next });

		expect(getSession).toHaveBeenCalledWith({ query: { disableCookieCache: "true" } });
		expect(next).toHaveBeenCalledWith({ ctx: { custom: true } });
	});
});

// ─── Custom authorize callback ───────────────────────────────────────

describe("custom authorize callback", () => {
	test("receives authData, ctx and next", async () => {
		const { auth } = signedIn();
		const next = createMockNext();
		const ctx = { orgId: "org-42" };
		const authorize = vi.fn().mockImplementation(({ next: n, authData: data }) => n({ ctx: { auth: data } }));

		await neonAuth(auth, { authorize })({ ...baseMiddlewareArgs, ctx, next });

		expect(authorize).toHaveBeenCalledExactlyOnceWith({ authData, ctx, next });
		expect(next).toHaveBeenCalledWith({ ctx: { auth: authData } });
	});

	test.each([
		["null data", { data: null, error: null }],
		["null user and session", { data: { user: null, session: null }, error: null }],
		["a 401 error", { data: null, error: { message: "Unauthorized", status: 401, statusText: "Unauthorized" } }],
	])("receives null authData when signed out (%s)", async (_, response) => {
		const { auth } = createMockAuth(response);
		const authorize = vi.fn().mockImplementation(({ next: n }) => n());

		await neonAuth(auth, { authorize })({ ...baseMiddlewareArgs, next: createMockNext() });

		expect(authorize).toHaveBeenCalledWith(expect.objectContaining({ authData: null }));
	});

	test("can throw to block the request", async () => {
		const { auth } = signedIn();
		const next = createMockNext();
		const forbidden = new Error("Forbidden");

		await expect(
			neonAuth(auth, { authorize: () => Promise.reject(forbidden) })({ ...baseMiddlewareArgs, next })
		).rejects.toBe(forbidden);

		expect(next).not.toHaveBeenCalled();
	});
});

// ─── Failures of Neon Auth ───────────────────────────────────────────

describe("Neon Auth failures", () => {
	test("throws the SDK error as cause instead of calling unauthorized()", async () => {
		const { auth } = createMockAuth({ data: null, error: outage });
		const next = createMockNext();

		await expect(neonAuth(auth)({ ...baseMiddlewareArgs, next })).rejects.toMatchObject({
			message: "Neon Auth request failed: Unable to connect to authentication server (status 502, code NETWORK_ERROR)",
			cause: outage,
		});

		expect(next).not.toHaveBeenCalled();
	});

	test("does not run authorize", async () => {
		const { auth } = createMockAuth({ data: null, error: outage });
		const authorize = vi.fn();

		await expect(
			neonAuth(auth, { authorize })({ ...baseMiddlewareArgs, next: createMockNext() })
		).rejects.toMatchObject({ cause: outage });

		expect(authorize).not.toHaveBeenCalled();
	});

	test("propagates an exception from the SDK", async () => {
		const failure = new Error("boom");
		const auth = { getSession: vi.fn().mockRejectedValue(failure) } as unknown as NeonAuth;

		await expect(neonAuth(auth)({ ...baseMiddlewareArgs, next: createMockNext() })).rejects.toBe(failure);
	});
});

// ─── Real action client ──────────────────────────────────────────────

describe("with a safe action client", () => {
	test("gives the action the session and the context of previous middleware", async () => {
		const { auth } = signedIn();
		const action = createSafeActionClient()
			.use(({ next }) => next({ ctx: { orgId: "org-42" } }))
			.use(neonAuth(auth))
			.action(async ({ ctx }) => ({ id: ctx.auth.user.id, expiresAt: ctx.auth.session.expiresAt, orgId: ctx.orgId }));

		await expect(action()).resolves.toEqual({ data: { id: "user-1", expiresAt: date, orgId: "org-42" } });
	});

	test("an outage goes through handleServerError and does not run the action", async () => {
		const { auth } = createMockAuth({ data: null, error: outage });
		const handleServerError = vi.fn(() => "Try again later");
		const serverCode = vi.fn();
		const action = createSafeActionClient({ handleServerError }).use(neonAuth(auth)).action(serverCode);

		await expect(action()).resolves.toEqual({ serverError: "Try again later" });

		expect(handleServerError).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ cause: outage }),
			expect.anything()
		);
		expect(serverCode).not.toHaveBeenCalled();
	});

	test("a signed out call throws unauthorized() to Next.js, not to handleServerError", async () => {
		const { auth } = createMockAuth({ data: null, error: null });
		const handleServerError = vi.fn(() => "Try again later");
		const action = createSafeActionClient({ handleServerError })
			.use(neonAuth(auth))
			.action(async () => {});

		await expect(action()).rejects.toBe(unauthorizedError);

		expect(handleServerError).not.toHaveBeenCalled();
	});
});
