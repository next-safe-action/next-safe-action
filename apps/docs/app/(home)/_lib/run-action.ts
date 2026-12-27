import {
	createSafeActionClient,
	DEFAULT_SERVER_ERROR_MESSAGE,
	isNavigationError,
	returnServerError,
} from "next-safe-action";
import { redirect } from "next/navigation";
import { sleep } from "./geometry";

export type SchemaLibrary = "zod" | "valibot" | "yup";
export type StepName = "auth" | "inputSchema" | "server";
export type ResultKey = "data" | "validationErrors" | "serverError";
export type CallKind = ResultKey | "navigation";
/** The ways a call can end, from the point of view of a visitor. */
export type Outcome = "passed" | "rejected" | "signedOut" | "refused" | "crashed" | "redirected";

/** What the forms of the page send. */
export type Profile = { name: string; email: string };

export type CallConfig = {
	name: string | number;
	email: string;
	isSignedIn: boolean;
	library: SchemaLibrary;
	server: "return" | "refuse" | "crash" | "redirect";
	returns: "user" | "name";
};

/** Times are in milliseconds from the start of the call, and `end` is null while the step runs. */
export type Step = { name: StepName; start: number; end: number | null; hasFailed: boolean };

export type Call = {
	id: number;
	config: CallConfig;
	startedAt: number;
	/** Null while the call runs. */
	duration: number | null;
	steps: Step[];
	kind: CallKind | null;
	result: Partial<Record<ResultKey, unknown>>;
};

export const STEP_NAMES: readonly StepName[] = ["auth", "inputSchema", "server"];
export const RESULT_KEYS: readonly ResultKey[] = ["data", "validationErrors", "serverError"];
export const DEFAULT_CONFIG: Omit<CallConfig, keyof Profile> = {
	isSignedIn: true,
	library: "zod",
	server: "return",
	returns: "user",
};

export async function loadZod() {
	const { z } = await import("zod");
	// The default error messages are a side effect that bundlers drop, because the package is marked as free of them.
	z.config(z.locales.en());
	return z;
}

// Loaded on demand, the page only needs them once an action runs.
async function loadSchema(library: SchemaLibrary) {
	switch (library) {
		case "zod": {
			const z = await loadZod();
			return z.object({ name: z.string().trim().min(2).max(20), email: z.email() });
		}
		case "valibot": {
			const v = await import("valibot");
			return v.object({
				name: v.pipe(v.string(), v.trim(), v.minLength(2), v.maxLength(20)),
				email: v.pipe(v.string(), v.email()),
			});
		}
		case "yup": {
			const yup = await import("yup");
			return yup.object({
				name: yup.string().trim().min(2).max(20).required(),
				email: yup.string().email().required(),
			});
		}
	}
}

/** What the page sends by itself. The server does it, so that the page opens with a result to look at. */
export const OPENING_PROFILE: Profile = { name: "Ada", email: "ada@example.com" };
/** Calls made in the browser count from 1. */
export const OPENING_CALL_ID = 0;

/** What the server logs when the database is lost. It never reaches the caller. */
export const DATABASE_ERROR = "connect ECONNREFUSED 10.0.0.4";

const db = {
	updateUser: async (id: string, input: Profile) => ({ id, ...input }),
};

let lastId = 0;

/**
 * Runs the `updateProfile` action of this page with the real library, and times every step from inside of it.
 * The delays stand in for a session lookup and a database, `pace` stretches them, and 0 removes them.
 */
export async function runAction(
	input: Partial<CallConfig> & Pick<CallConfig, keyof Profile>,
	{ pace = 1, onChange }: { pace?: number; onChange?: (call: Call) => void } = {}
): Promise<Call> {
	const config = { ...DEFAULT_CONFIG, ...input };
	const schema = await loadSchema(config.library);

	let call: Call = {
		id: ++lastId,
		config,
		startedAt: performance.now(),
		duration: null,
		steps: [],
		kind: null,
		result: {},
	};
	const update = (changes: Partial<Call>) => {
		call = { ...call, ...changes };
		onChange?.(call);
	};
	const elapsed = () => performance.now() - call.startedAt;
	const startStep = (name: StepName) =>
		update({ steps: [...call.steps, { name, start: elapsed(), end: null, hasFailed: false }] });
	const endStep = (name: StepName, hasFailed = false) =>
		update({
			steps: call.steps.map((step) =>
				step.name === name && step.end === null ? { ...step, end: elapsed(), hasFailed } : step
			),
		});

	const updateProfile = createSafeActionClient({
		handleServerError: () => DEFAULT_SERVER_ERROR_MESSAGE,
	})
		.use(async ({ next }) => {
			startStep("auth");
			await sleep(90 * pace);
			endStep("auth", !config.isSignedIn);
			if (!config.isSignedIn) throw new Error("Not signed in");
			return next({ ctx: { userId: "u_1" } });
		})
		.use(async ({ next }) => {
			startStep("inputSchema");
			const result = await next();
			// Still open here only when the input was rejected, because `useValidated` never ran.
			endStep("inputSchema", true);
			return result;
		})
		.inputSchema(schema)
		.useValidated(async ({ next }) => {
			endStep("inputSchema");
			return next();
		})
		.action(async ({ parsedInput, ctx }) => {
			startStep("server");
			await sleep(220 * pace);
			endStep("server", config.server !== "return");
			if (config.server === "crash") throw new Error(DATABASE_ERROR);
			if (config.server === "refuse") returnServerError("That name is taken");
			if (config.server === "redirect") redirect("/profile");
			if (config.returns === "name") return { saved: parsedInput.name };
			return db.updateUser(ctx.userId, parsedInput);
		});

	if (onChange) {
		// The page paints the new call first, so that this work is not counted as part of it.
		onChange(call);
		await sleep(20);
		call = { ...call, startedAt: performance.now() };
	}
	try {
		// The schema decides what a wrong input is, so this has to accept one.
		const result = await updateProfile({ name: config.name as string, email: config.email });
		update({
			result,
			kind: RESULT_KEYS.find((key) => result[key] !== undefined) ?? null,
			duration: elapsed(),
		});
	} catch (error) {
		if (!isNavigationError(error)) throw error;
		update({ kind: "navigation", duration: elapsed() });
	}
	return call;
}

export const isRunning = (call: Call) => call.duration === null;
export const failedStep = (call: Call) => call.steps.find((step) => step.hasFailed);
export const ranServerCode = (call: Call) => call.steps.some((step) => step.name === "server");

export function outcomeOf(call: Call): Outcome {
	if (call.kind === "data") return "passed";
	if (call.kind === "navigation") return "redirected";
	if (call.kind === "validationErrors") return "rejected";
	if (!call.config.isSignedIn) return "signedOut";
	return call.config.server === "crash" ? "crashed" : "refused";
}

/** The status that `useAction` gives for the same call. */
export function statusOf(call: Call) {
	if (isRunning(call)) return "executing";
	if (call.kind === "data") return "hasSucceeded";
	return call.kind === "navigation" ? "hasNavigated" : "hasErrored";
}

/** Length of the time axis, in milliseconds. It starts out long enough for every call that the inspector sends. */
export const timeScale = (call: Call) =>
	Math.max(500, Math.ceil((call.duration ?? performance.now() - call.startedAt) / 100) * 100);
