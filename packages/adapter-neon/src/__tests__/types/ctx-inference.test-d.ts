import type { NeonAuth } from "@neon/auth/next/server";
import type { NeonPostgrestClient } from "@neon/postgrest-js";
import { createSafeActionClient } from "next-safe-action";
import { expectTypeOf, test } from "vitest";
import type { NeonAuthData } from "../..";
import { neonAuth } from "../..";
import { neonDataApi } from "../../data-api";

declare const auth: NeonAuth;

type Note = { id: number; title: string; user_id: string };
type Database = {
	public: {
		Tables: {
			notes: { Row: Note; Insert: { title: string }; Update: { title?: string }; Relationships: [] };
		};
		Views: {};
		Functions: {};
	};
};

// ─── neonAuth ────────────────────────────────────────────────────────

test("auth data has the fields that the SDK declares", () => {
	// The other tests compare with this type, so they would prove nothing if it were `any`.
	expectTypeOf<NeonAuthData>().not.toBeAny();
	expectTypeOf<NeonAuthData["user"]["id"]>().toEqualTypeOf<string>();
	expectTypeOf<NeonAuthData["user"]["email"]>().toEqualTypeOf<string>();
	expectTypeOf<NeonAuthData["user"]["createdAt"]>().toEqualTypeOf<Date>();
	expectTypeOf<NeonAuthData["session"]["userId"]>().toEqualTypeOf<string>();
	expectTypeOf<NeonAuthData["session"]["expiresAt"]>().toEqualTypeOf<Date>();
});

test("default flow adds ctx.auth and keeps the context of previous middleware", () => {
	createSafeActionClient()
		.use(({ next }) => next({ ctx: { orgId: "org-42" } }))
		.use(neonAuth(auth))
		.action(async ({ ctx }) => {
			expectTypeOf(ctx.orgId).toEqualTypeOf<string>();
			expectTypeOf(ctx.auth).toEqualTypeOf<NeonAuthData>();
		});
});

test("disableCookieCache alone keeps the default context", () => {
	createSafeActionClient()
		.use(neonAuth(auth, { disableCookieCache: true }))
		.action(async ({ ctx }) => {
			expectTypeOf(ctx.auth).toEqualTypeOf<NeonAuthData>();
		});
});

test("authorize gets the previous context and decides the next one", () => {
	createSafeActionClient()
		.use(({ next }) => next({ ctx: { orgId: "org-42" } }))
		.use(
			neonAuth(auth, {
				disableCookieCache: true,
				authorize: ({ ctx, authData, next }) => {
					expectTypeOf(ctx).toEqualTypeOf<{ orgId: string }>();
					expectTypeOf(authData).toEqualTypeOf<NeonAuthData | null>();
					return next({ ctx: { userId: authData?.user.id } });
				},
			})
		)
		.action(async ({ ctx }) => {
			expectTypeOf(ctx.orgId).toEqualTypeOf<string>();
			expectTypeOf(ctx.userId).toEqualTypeOf<string | undefined>();
			expectTypeOf(ctx).not.toHaveProperty("auth");
		});
});

test("authorize gets an empty context without previous middleware", () => {
	createSafeActionClient().use(
		neonAuth(auth, {
			authorize: ({ ctx, next }) => {
				expectTypeOf(ctx).toEqualTypeOf<{}>();
				return next();
			},
		})
	);
});

// ─── neonDataApi ─────────────────────────────────────────────────────

test("ctx.dataApi is typed by the generated database types", () => {
	createSafeActionClient()
		.use(neonAuth(auth))
		.use(neonDataApi<Database>(auth, { dataApiUrl: "" }))
		.action(async ({ ctx }) => {
			expectTypeOf(ctx.auth).toEqualTypeOf<NeonAuthData>();
			expectTypeOf(ctx.dataApi).toEqualTypeOf<NeonPostgrestClient<Database>>();

			const { data } = await ctx.dataApi.from("notes").select("id, title").single();
			expectTypeOf(data).toEqualTypeOf<{ id: number; title: string } | null>();

			// @ts-expect-error the table does not exist
			ctx.dataApi.from("missing");
			// @ts-expect-error the column has another type
			ctx.dataApi.from("notes").insert({ title: 1 });
		});
});

test("the schema must exist in the database types", () => {
	// @ts-expect-error there is no "app" schema
	neonDataApi<Database>(auth, { dataApiUrl: "", options: { db: { schema: "app" } } });
});

test("a schema other than public must also be passed as a value, because the types alone don't change the request", () => {
	type WithApp = Database & {
		app: {
			Tables: { logs: { Row: { id: number }; Insert: {}; Update: {}; Relationships: [] } };
			Views: {};
			Functions: {};
		};
	};

	// @ts-expect-error the queries would go to the default schema of the endpoint
	neonDataApi<WithApp, "app">(auth, { dataApiUrl: "" });
	// @ts-expect-error same, with other options
	neonDataApi<WithApp, "app">(auth, { dataApiUrl: "", options: { global: { fetch } } });
	// @ts-expect-error the value is another schema
	neonDataApi<WithApp, "app">(auth, { dataApiUrl: "", options: { db: { schema: "public" } } });

	neonDataApi<WithApp, "public">(auth, { dataApiUrl: "" });
	neonDataApi(auth, { dataApiUrl: "" });
	neonDataApi(auth, { dataApiUrl: "", options: { db: { schema: "app" } } });

	createSafeActionClient()
		.use(neonDataApi<WithApp, "app">(auth, { dataApiUrl: "", options: { db: { schema: "app" } } }))
		.action(async ({ ctx }) => {
			expectTypeOf(ctx.dataApi).toEqualTypeOf<NeonPostgrestClient<WithApp, "app">>();
		});
});
