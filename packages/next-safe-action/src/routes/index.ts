import { inspectFrameworkError } from "../next/errors";
import { ActionValidationError } from "../validation-errors";
import { isParameter, methods } from "./router";
import type { HttpError, RouteContext, RouteHandlersOptions, Router } from "./types";

export { HttpStatus } from "./http-status";
export type { ErrorStatus, SuccessStatus } from "./http-status";
export { generateOpenApiDocument } from "./openapi";
export type { OpenApiDocumentOptions } from "./openapi";
export { createRouter, mergeRouters } from "./router";
export type * from "./types";

class PreparationError extends Error {
	constructor(
		public status: number,
		public code: string,
		message: string
	) {
		super(message);
	}
}
function fail(status: number, code: string, message: string): never {
	throw new PreparationError(status, code, message);
}
function isJsonMediaType(mediaType: string) {
	return mediaType === "application/json" || /^application\/[a-z0-9!#$&^_.+-]+\+json$/.test(mediaType);
}
async function readInput(request: Request, limit: number): Promise<unknown> {
	// A declared media type is checked even for an empty body, so an empty cross-site form post cannot run an action.
	const mediaType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
	if (mediaType !== undefined && !isJsonMediaType(mediaType))
		fail(415, "UNSUPPORTED_MEDIA_TYPE", "A JSON content type is required");
	const reader = request.body?.getReader();
	if (!reader) return undefined;
	let size = 0;
	const chunks: Uint8Array[] = [];
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			size += value.byteLength;
			if (size > limit) {
				await reader.cancel();
				fail(413, "BODY_TOO_LARGE", "Request body is too large");
			}
			chunks.push(value);
		}
	} finally {
		reader.releaseLock();
	}
	if (!size) return undefined;
	if (mediaType === undefined) fail(415, "UNSUPPORTED_MEDIA_TYPE", "A JSON content type is required");
	const bytes = new Uint8Array(size);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.byteLength;
	}
	try {
		return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
	} catch {
		return fail(400, "INVALID_JSON", "Invalid JSON body");
	}
}
function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
// Next.js decodes catch-all segments after splitting, so "%2F" can put a slash inside a single parameter value.
function isParameterValue(value: string | undefined) {
	return !!value && value !== "." && value !== ".." && !value.includes("/");
}
function headerValue(request: Request, name: string) {
	return request.headers.get(name)?.split(",")[0]?.trim() || undefined;
}
// Same-origin detection follows Next.js Server Actions for the host (X-Forwarded-Host, then Host) and additionally
// compares the scheme (X-Forwarded-Proto, then the request URL). Next.js builds `request.url` from the configured
// hostname, not from the request, so its host is used only when no Host header reached the handler.
// An https origin matches whatever scheme the server sees: behind a proxy that terminates TLS without
// X-Forwarded-Proto, Next.js sets that header to "http" itself, and an https page is at least as trusted as an http one
// on the same host. The opposite, an http origin calling an https app, never matches.
function isSameOrigin(origin: string, request: Request): boolean {
	try {
		const from = new URL(origin);
		const url = new URL(request.url);
		const host = headerValue(request, "x-forwarded-host") ?? headerValue(request, "host") ?? url.host;
		const seen = headerValue(request, "x-forwarded-proto") ?? url.protocol.slice(0, -1);
		const scheme = from.protocol === "https:" ? "https" : seen;
		return from.origin !== "null" && new URL(scheme + "://" + host).origin === from.origin;
	} catch {
		return false;
	}
}
function parseAllowedOrigin(entry: string): string {
	let url: URL | undefined;
	try {
		url = new URL(entry);
	} catch {
		/* Reported below. */
	}
	// Credentials, a path, a query or a hash make `href` longer, and opaque origins serialize as "null".
	if (!url || url.href !== url.origin + "/" || url.hostname.includes("*"))
		throw new TypeError(
			`Invalid allowed origin "${entry}": ` +
				(entry === "*"
					? 'to accept every origin, set allowedOrigins to "*" instead of a list'
					: 'use an exact origin such as "https://app.example.com"')
		);
	return url.origin;
}
const validationErrorBrand = Symbol.for("next-safe-action.validation-error.v1");
// Also matches errors thrown by a duplicate copy of the core package.
function isValidationError(error: unknown): error is { validationErrors: unknown } {
	return (
		error instanceof ActionValidationError ||
		(error instanceof Error && (error as unknown as Record<symbol, unknown>)[validationErrorBrand] === true)
	);
}
const accessErrors: Record<number, [code: string, message: string]> = {
	401: ["UNAUTHORIZED", "Unauthorized"],
	403: ["FORBIDDEN", "Forbidden"],
	404: ["NOT_FOUND", "Not found"],
};
export function createRouteHandlers(router: Pick<Router, "routes">, options: RouteHandlersOptions = {}) {
	if (!Array.isArray((router as Partial<Router> | undefined)?.routes))
		throw new TypeError("createRouteHandlers expects a router from createRouter()");
	// Concrete templates are matched before parameterized ones. Node 18 does not support toSorted.
	// oxlint-disable-next-line unicorn/no-array-sort
	const table = [...router.routes].sort(
		(a, b) => a.segments.filter(isParameter).length - b.segments.filter(isParameter).length
	);
	const limit = options.maxBodyBytes ?? 1024 * 1024;
	if (!Number.isSafeInteger(limit) || limit < 0) throw new TypeError("Invalid maxBodyBytes");
	const { allowedOrigins = [] } = options;
	if (allowedOrigins !== "*" && !Array.isArray(allowedOrigins))
		throw new TypeError('allowedOrigins must be a list of origins or "*"');
	const origins = allowedOrigins === "*" ? "*" : new Set(allowedOrigins.map(parseAllowedOrigin));
	if (options.onError !== undefined && typeof options.onError !== "function") throw new TypeError("Invalid onError");
	const handler = async (request: Request, context: RouteContext): Promise<Response> => {
		const headers = new Headers({ "Cache-Control": "no-store" });
		const json = (body: unknown, status: number) => {
			headers.set("Content-Type", "application/json");
			return new Response(JSON.stringify(body), { status, headers });
		};
		const error = (status: number, code: string, message: string) =>
			json({ httpError: { code, message } } satisfies HttpError, status);
		const internalError = (cause: unknown) => {
			try {
				const reported: unknown = options.onError?.(cause, { request });
				// Reporting must never change or delay the response, so async reporters are not awaited.
				if (reported && typeof (reported as PromiseLike<unknown>).then === "function")
					void Promise.resolve(reported).catch(() => {});
			} catch {
				/* Reporting must never change the response. */
			}
			return error(500, "INTERNAL_ERROR", "Internal server error");
		};
		try {
			const origin = request.headers.get("origin");
			if (origin !== null && !isSameOrigin(origin, request)) {
				if (origins === "*") {
					// Browsers attach cookies on their own, so accepting them from every origin would allow CSRF.
					if (request.headers.has("cookie"))
						fail(
							403,
							"ORIGIN_NOT_ALLOWED",
							'Cookies are not accepted from other origins when allowedOrigins is "*". Send the request without cookies, or list the origin.'
						);
				} else if (!origins.has(origin))
					fail(
						403,
						"ORIGIN_NOT_ALLOWED",
						"Origin is not allowed. If this is your app, forward the X-Forwarded-Host header or add the origin to allowedOrigins."
					);
			}
			// Next.js names the catch-all key after its folder, and a route has at most one catch-all, so the only
			// array in params is the path whatever its name. Strings come from dynamic segments outside the catch-all.
			const arrays: unknown[][] = Object.values(await context.params).filter((value) => Array.isArray(value));
			if (arrays.length > 1) throw new TypeError("params contains more than one catch-all array");
			const rawPath = arrays[0] ?? [];
			if (rawPath.some((part) => typeof part !== "string")) fail(400, "INVALID_PATH", "Invalid catch-all path");
			const path = rawPath as string[];
			const matches = table.filter(
				({ segments }) =>
					segments.length === path.length &&
					segments.every((part, i) => (isParameter(part) ? isParameterValue(path[i]) : part === path[i]))
			);
			const first = matches[0];
			if (!first) return error(404, "NOT_FOUND", "Endpoint not found");
			// Select the most concrete template before selecting its method.
			const routes = matches.filter((route) => route.path === first.path);
			const route = routes.find(({ method }) => method === request.method);
			if (!route) {
				headers.set("Allow", methods.filter((method) => routes.some((match) => match.method === method)).join(", "));
				return error(405, "METHOD_NOT_ALLOWED", "Method is not allowed");
			}
			new Headers(route.config.headers).forEach((value, key) => {
				if (
					key !== "cache-control" &&
					key !== "content-type" &&
					key !== "content-length" &&
					!key.startsWith("access-control-")
				)
					headers.append(key, value);
			});
			const params = Object.fromEntries(
				route.segments.flatMap((part, i) => (isParameter(part) ? [[part.slice(1, -1), path[i]!]] : []))
			);
			let input = await readInput(request, limit);
			let prevResult: unknown = {};
			if (route.definition.stateful) {
				if (!isRecord(input) || Object.keys(input).some((key) => key !== "input" && key !== "prevResult"))
					fail(400, "INVALID_STATE", "Invalid state envelope");
				if ("prevResult" in input) {
					const parsed = await route.config.stateSchema!["~standard"].validate(input.prevResult);
					if (parsed.issues) fail(400, "INVALID_STATE", "Invalid previous result");
					prevResult = parsed.value;
				}
				input = input.input;
			}
			if (route.config.mapInput) input = await route.config.mapInput({ input, params, request });
			else if (Object.keys(params).length) {
				if (input !== undefined && !isRecord(input))
					fail(400, "INVALID_INPUT", "Path parameters require a JSON object body");
				// Path parameters win: authorization in proxies and middleware usually looks at the URL, not the body.
				input = { ...input, ...params };
			}
			const result = route.definition.stateful ? await route.action(prevResult, input) : await route.action(input);
			let status = route.config.successStatus ?? 200;
			if (result.validationErrors !== undefined) status = 400;
			else if (result.serverError !== undefined) {
				status = route.config.serverErrorStatus?.(result.serverError) ?? 500;
				if (!Number.isInteger(status) || status < 400 || status > 599)
					throw new TypeError("Invalid server error status");
			}
			return json(result, status);
		} catch (caught) {
			const signal = inspectFrameworkError(caught);
			if (signal?.kind === "other") throw caught;
			if (signal?.kind === "redirect") {
				try {
					// Header values are limited to Latin-1. Only non-ASCII characters are encoded, so escapes stay intact.
					headers.set("Location", signal.destination.replace(/[\u0080-\uffff]+/g, encodeURIComponent));
					return new Response(null, { status: 303, headers });
				} catch (invalid) {
					return internalError(invalid);
				}
			}
			if (signal?.kind === "access") {
				const [code, message] = accessErrors[signal.status] ?? ["ACCESS_DENIED", "Access denied"];
				return error(signal.status, code, message);
			}
			if (caught instanceof PreparationError) return error(caught.status, caught.code, caught.message);
			if (isValidationError(caught)) {
				try {
					return json({ validationErrors: caught.validationErrors }, 400);
				} catch (unserializable) {
					return internalError(unserializable);
				}
			}
			return internalError(caught);
		}
	};
	return { POST: handler, PUT: handler, PATCH: handler, DELETE: handler };
}
