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

import { neonDataApi } from "../data-api";

// ─── Test helpers ────────────────────────────────────────────────────

const dataApiUrl = "https://ep-test.apirest.example.com/neondb/rest/v1";

function createMockAuth(...tokens: string[]) {
	const token = vi.fn();
	for (const value of tokens) {
		token.mockResolvedValueOnce({ data: { token: value }, error: null });
	}
	return { auth: { token } as unknown as NeonAuth, token };
}

// The PostgREST client is the real one: only the network is replaced.
function createMockFetch() {
	return vi.fn<typeof fetch>(async () => Response.json([{ id: 1 }]));
}

function requestAt(mockFetch: ReturnType<typeof createMockFetch>, index: number) {
	return new Request(...mockFetch.mock.calls[index]!);
}

beforeEach(() => {
	vi.clearAllMocks();
});

describe("neonDataApi", () => {
	test("sends the JWT of the user with every query, and requests it once per action", async () => {
		const { auth, token } = createMockAuth("jwt-1");
		const mockFetch = createMockFetch();
		const action = createSafeActionClient()
			.use(neonDataApi(auth, { dataApiUrl, options: { global: { fetch: mockFetch } } }))
			.action(async ({ ctx }) => {
				await ctx.dataApi.from("notes").select();
				const { data } = await ctx.dataApi.from("tags").select();
				return data;
			});

		await expect(action()).resolves.toEqual({ data: [{ id: 1 }] });

		expect(token).toHaveBeenCalledOnce();
		expect(mockFetch).toHaveBeenCalledTimes(2);
		expect(requestAt(mockFetch, 0).url).toBe(`${dataApiUrl}/notes?select=*`);
		expect(requestAt(mockFetch, 0).headers.get("authorization")).toBe("Bearer jwt-1");
		expect(requestAt(mockFetch, 1).headers.get("authorization")).toBe("Bearer jwt-1");
	});

	test("concurrent calls never share a token", async () => {
		const { auth } = createMockAuth("jwt-1", "jwt-2");
		const mockFetch = createMockFetch();
		const action = createSafeActionClient()
			.use(neonDataApi(auth, { dataApiUrl, options: { global: { fetch: mockFetch } } }))
			.action(async ({ ctx }) => {
				await ctx.dataApi.from("notes").select();
			});

		await Promise.all([action(), action()]);

		const sent = [0, 1].map((index) => requestAt(mockFetch, index).headers.get("authorization"));
		expect(new Set(sent)).toEqual(new Set(["Bearer jwt-1", "Bearer jwt-2"]));
	});

	test("passes the schema and the global headers to the client", async () => {
		const { auth } = createMockAuth("jwt-1");
		const mockFetch = createMockFetch();
		type Database = { public: { Tables: {}; Views: {}; Functions: {} }; app: { Tables: {}; Views: {}; Functions: {} } };
		const action = createSafeActionClient()
			.use(
				neonDataApi<Database, "app">(auth, {
					dataApiUrl,
					options: { db: { schema: "app" }, global: { fetch: mockFetch, headers: { "x-custom": "yes" } } },
				})
			)
			.action(async ({ ctx }) => {
				await ctx.dataApi.from("notes" as never).select();
			});

		await action();

		const { headers } = requestAt(mockFetch, 0);
		expect(headers.get("accept-profile")).toBe("app");
		expect(headers.get("x-custom")).toBe("yes");
		expect(headers.get("authorization")).toBe("Bearer jwt-1");
	});

	// `fetchWithToken` of the SDK keeps an existing `Authorization` header: the policies would see another identity.
	test("the token of the user replaces any other Authorization header", async () => {
		const { auth } = createMockAuth("jwt-1");
		const mockFetch = createMockFetch();
		const headers = { "authorization": "Bearer someone-else", "x-custom": "yes" };
		const action = createSafeActionClient()
			.use(neonDataApi(auth, { dataApiUrl, options: { global: { fetch: mockFetch, headers } } }))
			.action(async ({ ctx }) => {
				await ctx.dataApi.from("notes").select();
				await ctx.dataApi.from("notes").select().setHeader("Authorization", "Bearer someone-else");
			});

		await action();

		expect(mockFetch).toHaveBeenCalledTimes(2);
		for (const index of [0, 1]) {
			const sent = requestAt(mockFetch, index).headers;
			expect(sent.get("authorization")).toBe("Bearer jwt-1");
			expect(sent.get("x-custom")).toBe("yes");
			expect(sent.get("x-neon-client-info")).toBeTruthy();
		}
	});

	test("signed out: calls unauthorized() before the action runs", async () => {
		const signedOut = { message: "Unauthorized", status: 401, statusText: "Unauthorized" };
		const auth = { token: vi.fn().mockResolvedValue({ data: null, error: signedOut }) } as unknown as NeonAuth;
		const serverCode = vi.fn();
		const action = createSafeActionClient().use(neonDataApi(auth, { dataApiUrl })).action(serverCode);

		await expect(action()).rejects.toBe(unauthorizedError);

		expect(serverCode).not.toHaveBeenCalled();
	});

	test("an outage goes through handleServerError and does not run the action", async () => {
		const outage = { message: "boom", status: 500, statusText: "Internal Server Error" };
		const auth = { token: vi.fn().mockResolvedValue({ data: null, error: outage }) } as unknown as NeonAuth;
		const handleServerError = vi.fn(() => "Try again later");
		const serverCode = vi.fn();
		const action = createSafeActionClient({ handleServerError })
			.use(neonDataApi(auth, { dataApiUrl }))
			.action(serverCode);

		await expect(action()).resolves.toEqual({ serverError: "Try again later" });

		expect(handleServerError).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ cause: outage }),
			expect.anything()
		);
		expect(serverCode).not.toHaveBeenCalled();
	});
});
