import type { Node } from "fumadocs-core/page-tree";
import { source } from "@/lib/source";

const SITE_URL = "https://next-safe-action.dev";
/** An agent that is short on context can skip a section with the name "Optional", see https://llmstxt.org. */
const OPTIONAL_SECTIONS = ["Migrations"];

const INTRO = `# next-safe-action

> Type safe, validated Server Actions for Next.js. A TypeScript library with a chainable client that adds input validation, optional output validation, middleware and typed results to Server Actions, plus React hooks to call them.

The links below open the Markdown version of each docs page. To get it from a normal docs URL, add \`.md\`. Read the quick start first, then only the pages that your task needs.

Requirements: Next.js 14 or later with the App Router, React 18.2 or later, TypeScript 5 or later, and a validation library that supports Standard Schema, such as Zod, Valibot or ArkType.

\`\`\`bash
npm install next-safe-action zod
\`\`\`

\`\`\`ts
// src/lib/safe-action.ts
import { createSafeActionClient } from "next-safe-action";

export const actionClient = createSafeActionClient();
\`\`\`

\`\`\`ts
// src/app/actions.ts
"use server";

import { z } from "zod";
import { actionClient } from "@/lib/safe-action";

export const updateUser = actionClient
	.inputSchema(z.object({ name: z.string().min(3) }))
	.action(async ({ parsedInput }) => {
		return { name: parsedInput.name };
	});
\`\`\`

\`\`\`tsx
// src/app/user-form.tsx
"use client";

import { useAction } from "next-safe-action/hooks";
import { updateUser } from "./actions";

export function UserForm() {
	const { execute, result, isExecuting } = useAction(updateUser);

	return (
		<button disabled={isExecuting} onClick={() => execute({ name: "Ada" })}>
			{result.data ? \`Saved \${result.data.name}\` : "Save"}
		</button>
	);
}
\`\`\`

Things to know:

- By default, an action resolves to an object with at most one of \`data\`, \`validationErrors\` and \`serverError\`. Check these instead of wrapping the call in \`try\`/\`catch\`. It throws instead when \`throwServerError\` or \`throwValidationErrors\` is on.
- \`redirect()\`, \`notFound()\` and the other navigation functions of Next.js work by throwing. If you catch errors around them, throw these again.
- Errors thrown on the server reach the client as a generic \`serverError\` message, unless \`handleServerError\` returns a different one. To send a message to the client on purpose, call \`returnServerError()\` in the action.
- The order is: \`use()\` middleware, input validation, \`useValidated()\` middleware, server code, output validation if the action has an \`outputSchema()\`. Without one, the returned value is typed but not checked. \`use()\` middleware runs before validation, so it gets the raw \`clientInput\` and no \`parsedInput\`.
- Middleware must return the result of \`next()\`. Pass data to the action with \`next({ ctx: { ... } })\`.
- Every method of the client returns a new client, so assign the result: \`const authClient = actionClient.use(...)\`.
- Import from \`next-safe-action\` on the server, and from \`next-safe-action/hooks\` in Client Components.`;

type Section = { title: string; links: string[] };

/** The text of `llms.txt`: what an agent has to know first, then a link to the Markdown of every page. */
export function getLLMsIndex() {
	const sections: Section[] = [];
	const optional: Section = {
		title: "Optional",
		links: [
			`- [Full documentation](${SITE_URL}/llms-full.txt): Every page in one file. It is long, so prefer the single pages.`,
			"- [Agent skills](https://github.com/next-safe-action/skills): Install them with `npx skills add next-safe-action/skills`.",
		],
	};
	let current = optional;

	const addNode = (node: Node) => {
		if (node.type === "separator") {
			const title = typeof node.name === "string" ? node.name : "";
			if (OPTIONAL_SECTIONS.includes(title)) {
				current = optional;
			} else {
				current = { title, links: [] };
				sections.push(current);
			}
		} else if (node.type === "page") {
			const page = source.getNodePage(node);
			const url = page ? `${SITE_URL}${page.url}.md` : node.url;
			const name = page?.data.title ?? (typeof node.name === "string" ? node.name : url);
			const description = page?.data.description ? `: ${page.data.description}` : "";
			current.links.push(`- [${name}](${url})${description}`);
		} else {
			// The pages of a folder go in the section that the folder is in.
			if (node.index) addNode(node.index);
			node.children.forEach(addNode);
		}
	};
	source.pageTree.children.forEach(addNode);

	const lists = [...sections, optional].map(({ title, links }) => `## ${title}\n\n${links.join("\n")}`);
	return `${[INTRO, ...lists].join("\n\n")}\n`;
}
