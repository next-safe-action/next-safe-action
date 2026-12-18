import { isParameter } from "./router";
import type {
	JsonSchema,
	OpenApiErrors,
	OpenApiParameter,
	OpenApiSecurityRequirement,
	OpenApiSecurityScheme,
	Router,
	Schema,
} from "./types";

/** `serverErrorSchema` and `validationErrorsSchema` are the defaults for every route; a route's `openapi` overrides them. */
export type OpenApiDocumentOptions = OpenApiErrors & {
	info: { title: string; version: string; description?: string };
	servers?: { url: string; description?: string }[];
	/** Authentication methods by name, for `security` to refer to. They document the API and do not protect it. */
	securitySchemes?: Record<string, OpenApiSecurityScheme>;
	/** Default security requirements of every route. A route's `openapi.security` replaces them. */
	security?: readonly OpenApiSecurityRequirement[];
};
const locations: readonly OpenApiParameter["in"][] = ["path", "query", "header", "cookie"];
// Keywords whose values are instance data, not subschemas.
const dataKeywords = new Set(["const", "default", "enum", "example", "examples"]);
// Keywords whose values are maps of arbitrary names to subschemas.
const schemaMaps = new Set(["properties", "patternProperties", "$defs", "definitions", "dependentSchemas"]);
// OpenAPI tells tools to ignore header parameters with these names.
const ignoredHeaders = new Set(["accept", "authorization", "content-type"]);
const componentKey = /[^A-Za-z0-9._-]/g;
function unescapePointer(token: string): string {
	try {
		token = decodeURIComponent(token);
	} catch {
		/* Keep the raw token. */
	}
	return token.replaceAll("~1", "/").replaceAll("~0", "~");
}

function envelope(key: string, schema: JsonSchema): JsonSchema {
	return { type: "object", required: [key], additionalProperties: false, properties: { [key]: schema } };
}
function response(description: string, schema: JsonSchema) {
	return { description, content: { "application/json": { schema } } };
}

export function generateOpenApiDocument(router: Pick<Router, "routes">, options: OpenApiDocumentOptions) {
	const schemas: Record<string, JsonSchema> = {};
	const paths: Record<string, Record<string, unknown>> = {};
	const operationIds = new Set<string>();
	const { securitySchemes = {} } = options;
	for (const name of Object.keys(securitySchemes))
		if (!/^[A-Za-z0-9._-]+$/.test(name))
			throw new TypeError(`Invalid security scheme name "${name}": use letters, digits, dots, dashes and underscores`);
	function checkSecurity(label: string, requirements: readonly OpenApiSecurityRequirement[] = []) {
		for (const name of requirements.flatMap((requirement) => Object.keys(requirement)))
			if (!Object.hasOwn(securitySchemes, name))
				throw new TypeError(`${label}: unknown security scheme "${name}"; add it to securitySchemes`);
	}
	checkSecurity("security", options.security);
	function add(name: string, schema: JsonSchema) {
		if (Object.hasOwn(schemas, name)) throw new TypeError(name + ": duplicate schema component");
		schemas[name] = schema;
	}
	// Viewers such as Scalar and Redoc resolve references only against the OpenAPI document, so every generated
	// schema is flattened into components: its "$defs" become sibling components and its local references
	// ("#", "#/$defs/x", "#/properties/y") are rewritten to document references. "#/components/..." stays as is.
	function component(name: string, schema: JsonSchema): JsonSchema {
		if (typeof schema !== "boolean" && (!schema || typeof schema !== "object" || Array.isArray(schema)))
			throw new TypeError(name + ": invalid JSON Schema");
		const ref = { $ref: "#/components/schemas/" + name };
		if (typeof schema === "boolean") {
			add(name, schema);
			return ref;
		}
		const { $id: _id, $schema: _dialect, $defs, ...root } = schema;
		const defs = new Map<string, string>();
		if ($defs && typeof $defs === "object")
			for (const key of Object.keys($defs)) defs.set(key, name + "_" + key.replace(componentKey, "_"));
		const localRef = (value: string) => {
			const def = /^#\/\$defs\/([^/]+)(.*)$/.exec(value);
			const target = def && defs.get(unescapePointer(def[1]!));
			if (target) return "#/components/schemas/" + target + def[2];
			return "#/components/schemas/" + name + value.slice(1);
		};
		const rewrite = (node: unknown, isSchemaMap = false): unknown => {
			if (Array.isArray(node)) return node.map((item) => rewrite(item));
			if (!node || typeof node !== "object") return node;
			return Object.fromEntries(
				Object.entries(node).map(([key, value]) => {
					if (isSchemaMap) return [key, rewrite(value)];
					if (dataKeywords.has(key)) return [key, value];
					if (
						(key === "$ref" || key === "$dynamicRef") &&
						typeof value === "string" &&
						(value === "#" || value.startsWith("#/")) &&
						!unescapePointer(value).startsWith("#/components/")
					)
						return [key, localRef(value)];
					return [key, rewrite(value, schemaMaps.has(key))];
				})
			);
		};
		add(name, rewrite(root) as JsonSchema);
		for (const [key, target] of defs) add(target, rewrite(($defs as Record<string, unknown>)[key]) as JsonSchema);
		return ref;
	}
	const httpError = component("HttpError", {
		type: "object",
		required: ["httpError"],
		additionalProperties: false,
		properties: {
			httpError: {
				type: "object",
				required: ["code", "message"],
				additionalProperties: false,
				properties: { code: { type: "string" }, message: { type: "string" } },
			},
		},
	});
	function convert(
		name: string,
		schema: Schema | undefined,
		side: "input" | "output",
		override?: JsonSchema,
		edit: (schema: Record<string, unknown>) => JsonSchema | undefined = (schema) => schema
	): JsonSchema | undefined {
		if (override !== undefined) return component(name, override);
		const standard:
			| (Schema["~standard"] & {
					jsonSchema?: Record<"input" | "output", (options: { target: string }) => Record<string, unknown>>;
			  })
			| undefined = schema?.["~standard"];
		if (!standard?.jsonSchema) throw new TypeError(name + ": missing JSON Schema; provide an explicit override");
		let converted: Record<string, unknown>;
		try {
			converted = standard.jsonSchema[side]({ target: "draft-2020-12" });
		} catch (cause) {
			throw new TypeError(name + ": JSON Schema conversion failed; provide an explicit override", { cause });
		}
		const edited = edit(converted);
		return edited === undefined ? undefined : component(name, edited);
	}
	for (const route of router.routes) {
		const { definition } = route;
		const config = route.config.openapi;
		if (!config) continue;
		const id = config.operationId;
		if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(id) || operationIds.has(id))
			throw new TypeError("Invalid or duplicate operationId: " + id);
		operationIds.add(id);
		checkSecurity(id, config.security);
		if (definition.dynamicInputSchema && config.requestBodySchema === undefined)
			throw new TypeError(id + ": dynamic input schemas cannot be documented");
		if (route.config.mapInput && (config.requestBodySchema === undefined || config.parameters === undefined))
			throw new TypeError(id + ": mapInput requires requestBodySchema and parameters");
		const errors = {
			serverErrorSchema: config.serverErrorSchema ?? options.serverErrorSchema,
			validationErrorsSchema: config.validationErrorsSchema ?? options.validationErrorsSchema,
		};
		if (errors.serverErrorSchema === undefined || errors.validationErrorsSchema === undefined)
			throw new TypeError(id + ": explicit serverErrorSchema and validationErrorsSchema are required");
		const output = convert(id + "_Output", definition.outputSchema, "output", config.outputSchema)!;
		const serverError = component(id + "_ServerError", errors.serverErrorSchema);
		const validation = component(id + "_ValidationErrors", errors.validationErrorsSchema);
		const templateParameters = route.segments.filter(isParameter).map((part) => part.slice(1, -1));
		// Without mapInput, path parameters are input properties: they become parameters and leave the body schema.
		const merged = route.config.mapInput ? [] : templateParameters;
		let derivedParameters: OpenApiParameter[] = [];
		let bodyRequired: boolean | undefined;
		const split = (schema: Record<string, unknown>) => {
			const { properties, required, $defs } = schema ?? {};
			if (!properties || typeof properties !== "object" || merged.some((name) => !Object.hasOwn(properties, name)))
				throw new TypeError(
					id + ": path parameters must be input properties; provide requestBodySchema and parameters"
				);
			const all = properties as Record<string, JsonSchema>;
			if (!config.parameters)
				derivedParameters = merged.map((name) => {
					const property = all[name]!;
					// The input's $defs travel along, so references inside the property still resolve.
					const schema = $defs && typeof property === "object" ? { $defs, ...property } : property;
					return { name, in: "path", required: true, schema: component(id + "_Param_" + name, schema) };
				});
			const rest = Object.fromEntries(Object.entries(all).filter(([key]) => !merged.includes(key)));
			const stillRequired = Array.isArray(required) ? required.filter((key) => !merged.includes(key)) : [];
			bodyRequired = stillRequired.length > 0;
			if (!Object.keys(rest).length && !definition.stateful) return undefined;
			const { required: _required, ...body } = schema;
			return { ...body, properties: rest, ...(stillRequired.length ? { required: stillRequired } : {}) };
		};
		let request: JsonSchema | undefined;
		if (config.requestBodySchema !== undefined) request = component(id + "_Request", config.requestBodySchema);
		else if (definition.inputSchema)
			request = convert(id + "_Input", definition.inputSchema, "input", undefined, merged.length ? split : undefined);
		// Optionality cannot be inferred without running validators, so it defaults to "an input schema exists", or,
		// when path parameters were split off, to "another input property is required".
		const inputRequired = config.requestBodyRequired ?? bodyRequired ?? request !== undefined;
		if (definition.stateful) {
			const previous = convert(id + "_PrevResult", route.config.stateSchema, "input", config.prevResultSchema)!;
			// An override describes the complete HTTP envelope, not just its input field.
			if (config.requestBodySchema === undefined)
				request = {
					type: "object",
					additionalProperties: false,
					...(inputRequired ? { required: ["input"] } : {}),
					properties: { input: request ?? true, prevResult: previous },
				};
		}
		const parameters: OpenApiParameter[] = config.parameters ?? derivedParameters;
		const seen = new Set<string>();
		for (const parameter of parameters) {
			if (!parameter || typeof parameter.name !== "string" || !locations.includes(parameter.in))
				throw new TypeError(id + ": invalid parameter object");
			if (parameter.schema === undefined)
				throw new TypeError(id + ": parameter " + parameter.name + " requires schema");
			const lowerName = parameter.name.toLowerCase();
			if (parameter.in === "header" && ignoredHeaders.has(lowerName))
				throw new TypeError(
					`${id}: OpenAPI ignores the header parameter ${parameter.name}; ` +
						(lowerName === "authorization" ? "use security and securitySchemes instead" : "remove it")
				);
			const key = parameter.in + ":" + parameter.name;
			if (seen.has(key)) throw new TypeError(id + ": duplicate parameter " + parameter.name);
			seen.add(key);
			if (parameter.in === "path" && !templateParameters.includes(parameter.name))
				throw new TypeError(id + ": path parameter " + parameter.name + " is not in the template");
		}
		for (const name of templateParameters) {
			if (!parameters.some((p) => p.in === "path" && p.name === name && p.required === true))
				throw new TypeError(id + ": missing required path parameter {" + name + "}");
		}
		const responses: Record<string, ReturnType<typeof response> | Record<string, unknown>> = {};
		responses[route.config.successStatus ?? 200] = response(
			"Action result, including void success or middleware short-circuit",
			{ anyOf: [envelope("data", output), { type: "object", maxProperties: 0 }] }
		);
		for (const status of [401, 403, 404, 413, 415, 500]) responses[status] = response("HTTP error", httpError);
		responses[400] = response("Validation or HTTP error", {
			anyOf: [envelope("validationErrors", validation), httpError],
		});
		if (route.config.serverErrorStatus && !config.serverErrorStatuses?.length)
			throw new TypeError(id + ": serverErrorStatuses is required for status mapping");
		for (const status of route.config.serverErrorStatus ? config.serverErrorStatuses! : [500]) {
			if (!Number.isInteger(status) || status < 400 || status > 599)
				throw new TypeError(id + ": invalid server error status");
			responses[status] = response("Action or HTTP error", {
				anyOf: [
					envelope("serverError", serverError),
					httpError,
					...(status === 400 ? [envelope("validationErrors", validation)] : []),
				],
			});
		}
		responses[303] = { description: "Mutation redirect", headers: { Location: { schema: { type: "string" } } } };
		paths[route.path] ??= {};
		paths[route.path]![route.method.toLowerCase()] = {
			operationId: id,
			...(config.summary ? { summary: config.summary } : {}),
			...(config.description ? { description: config.description } : {}),
			...(config.tags ? { tags: config.tags } : {}),
			...(config.security ? { security: config.security } : {}),
			parameters,
			responses,
			...(request !== undefined
				? {
						requestBody: {
							required: definition.stateful || inputRequired,
							content: { "application/json": { schema: request } },
						},
					}
				: {}),
		};
	}
	return {
		openapi: "3.1.1",
		info: options.info,
		...(options.servers ? { servers: options.servers } : {}),
		...(options.security ? { security: options.security } : {}),
		paths,
		components: { schemas, ...(options.securitySchemes ? { securitySchemes } : {}) },
	};
}
