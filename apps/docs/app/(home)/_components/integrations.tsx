"use client";

import Link from "next/link";
import { Fragment, useState } from "react";
import { Code, Prose } from "./code";
import { Switch } from "./controls";
import { InstallCommand } from "./install-command";

type Adapter = "reactHookForm" | "tanstackQuery" | "betterAuth" | "neon";

const ADAPTERS: { id: Adapter; name: string; text: string; href: string; packages: string[] }[] = [
	{
		id: "reactHookForm",
		name: "React Hook Form",
		text: "`useHookFormAction` connects the form to the action, and shows server validation errors on the right fields.",
		href: "/docs/integrations/react-hook-form",
		packages: ["react-hook-form", "@hookform/resolvers", "@next-safe-action/adapter-react-hook-form"],
	},
	{
		id: "tanstackQuery",
		name: "TanStack Query",
		text: "`mutationOptions()` turns an action into a mutation for `useMutation`, and accepts its options, such as `retry`.",
		href: "/docs/integrations/tanstack-query",
		packages: ["@tanstack/react-query", "@next-safe-action/adapter-tanstack-query"],
	},
	{
		id: "betterAuth",
		name: "Better Auth",
		text: "`betterAuth()` reads the session, blocks signed out calls and adds the typed user to `ctx`.",
		href: "/docs/integrations/better-auth",
		packages: ["better-auth", "@next-safe-action/adapter-better-auth"],
	},
	{
		id: "neon",
		name: "Neon",
		text: "`neonAuth()` does the same for Neon Auth, and `neonDataApi()` runs every query as the signed in user.",
		href: "/docs/integrations/neon",
		packages: ["@neon/auth", "@next-safe-action/adapter-neon"],
	},
];

const GUIDES = [
	["form actions", "/docs/guides/form-actions"],
	["`redirect()` and `notFound()`", "/docs/advanced/framework-errors"],
	["output validation", "/docs/advanced/output-validation"],
	["bound arguments", "/docs/advanced/bind-arguments"],
	["file uploads", "/docs/advanced/file-uploads"],
	["metadata", "/docs/advanced/metadata"],
] as const;

type Change = { before: string; after?: string };
type CodeFile = { name: string; parts: Change[] };

function codeFiles(isOn: (adapter: Adapter) => boolean): CodeFile[] {
	const form = isOn("reactHookForm")
		? "const { form, handleSubmitWithAction } =\n  useHookFormAction(updateProfile, zodResolver(schema));"
		: isOn("tanstackQuery")
			? "const { mutate, isPending, error } =\n  useMutation(mutationOptions(updateProfile));"
			: undefined;
	const auth = isOn("betterAuth") ? "betterAuth" : isOn("neon") ? "neonAuth" : undefined;

	return [
		{
			name: "profile-form.tsx",
			parts: [{ before: "const { execute, result } = useAction(updateProfile);", after: form }],
		},
		{
			name: "safe-action.ts",
			parts: [
				{ before: "export const authClient = createSafeActionClient()" },
				{
					before: `  .use(async ({ next }) => {
    const session = await getSession();
    if (!session) throw new Error("Not signed in");
    return next({ ctx: { userId: session.userId } });
  });`,
					after: auth && `  .use(${auth}(auth));`,
				},
			],
		},
		{
			name: "actions.ts",
			parts: [
				{
					before: `export const updateProfile = authClient
  .inputSchema(schema)
  .action(async ({ parsedInput, ctx }) => {`,
				},
				{
					before: "    return db.updateUser(ctx.userId, parsedInput);",
					after: auth && "    return db.updateUser(ctx.auth.user.id, parsedInput);",
				},
				{ before: "  });" },
			],
		},
	];
}

export function Integrations() {
	const [active, setActive] = useState<Adapter[]>(["reactHookForm"]);
	const isOn = (adapter: Adapter) => active.includes(adapter);

	const toggle = (adapter: Adapter, isActive: boolean) => {
		// The adapters of each pair replace the same lines, so turning one on turns the other off.
		const rival = {
			reactHookForm: "tanstackQuery",
			tanstackQuery: "reactHookForm",
			betterAuth: "neon",
			neon: "betterAuth",
		}[adapter];
		setActive((current) => {
			const others = current.filter((other) => other !== adapter && !(isActive && other === rival));
			return isActive ? [...others, adapter] : others;
		});
	};
	const packages = ADAPTERS.filter(({ id }) => isOn(id)).flatMap((adapter) => adapter.packages);

	return (
		<section className="integrations" id="integrations" data-line="integrations">
			<div className="wrap">
				<h2>Swap a piece for a tool you already use</h2>
				<div className="integrations-grid">
					<div className="sheet">
						{codeFiles(isOn).map((file) => (
							<Fragment key={file.name}>
								<p className="file-name">{file.name}</p>
								<pre>
									{file.parts.map(({ before, after }) =>
										after ? (
											<Fragment key={before}>
												<del className="removed">
													<Code>{before}</Code>
												</del>
												<ins className="added">
													<Code>{after}</Code>
												</ins>
											</Fragment>
										) : (
											<Code key={before}>{before}</Code>
										)
									)}
								</pre>
							</Fragment>
						))}
					</div>
					<div>
						<ul className="adapters">
							{ADAPTERS.map(({ id, name, text, href }) => (
								<li key={id} className="adapter">
									<Switch isOn={isOn(id)} onChange={(isActive) => toggle(id, isActive)}>
										{name}
									</Switch>
									<p className="body-text">
										<Prose>{text}</Prose>{" "}
										<Link className="doc-link" href={href}>
											Setup guide
										</Link>
									</p>
								</li>
							))}
						</ul>
						<InstallCommand packages={["next-safe-action", "zod", ...packages]} />
					</div>
				</div>
				<p className="body-text also">
					The docs also cover{" "}
					{GUIDES.map(([text, href], i) => (
						<Fragment key={href}>
							<Link href={href}>
								<Prose>{text}</Prose>
							</Link>
							{i < GUIDES.length - 1 ? ", " : " and "}
						</Fragment>
					))}
					<Link href="/docs/advanced/standalone-middleware">middleware you can share between projects</Link>.
				</p>
			</div>
		</section>
	);
}
