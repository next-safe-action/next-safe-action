"use client";

import { useState } from "react";
import { CopyButton, RadioGroup } from "./controls";

const SITE = "next-safe-action.dev";
const SKILLS_COMMAND = "npx skills add next-safe-action/skills";

const SKILLS = {
	"safe-action-client":
		"Creating a client, defining actions, validating with Standard Schema and handling server errors",
	"safe-action-middleware":
		"Authentication, authorization, logging, rate limiting, extending ctx, and middleware that runs after validation",
	"safe-action-hooks":
		"useAction and useOptimisticAction, the status lifecycle, callbacks, and when to pick execute or executeAsync",
	"safe-action-forms": "The React Hook Form adapter, native form submission, file uploads and bound arguments in forms",
	"safe-action-validation-errors":
		"returnValidationErrors, formatted and flattened shapes, and custom shapes for your errors",
	"safe-action-advanced": "Bound arguments, metadata schemas, redirect and notFound, and the type utilities",
	"safe-action-testing":
		"Vitest patterns for testing actions, middleware, hooks, validation errors and framework errors",
	"safe-action-better-auth":
		"The betterAuth() middleware, typed session context, custom authorize callbacks and unauthorized()",
	"safe-action-tanstack-query":
		"mutationOptions(), handling ActionMutationError, optimistic updates and query invalidation",
};
type Skill = keyof typeof SKILLS;
const SKILL_OPTIONS = (Object.keys(SKILLS) as Skill[]).map((value) => ({ value, label: value }));

export type DocFormat = "page" | "index" | "full";

const FORMATS: Record<DocFormat, { title: string; text: string; path: string; suffix: string }> = {
	page: {
		title: "One page",
		text: "Add .md to the address of any docs page",
		path: "/docs/guides/middleware",
		suffix: ".md",
	},
	index: {
		title: "The index",
		text: "Every docs page with its description, so an agent can pick",
		path: "/",
		suffix: "llms.txt",
	},
	full: { title: "Everything", text: "The entire documentation in one file", path: "/", suffix: "llms-full.txt" },
};
const FORMAT_OPTIONS = (Object.keys(FORMATS) as DocFormat[]).map((value) => ({
	value,
	label: (
		<>
			<b>{FORMATS[value].title}</b>
			<span>{FORMATS[value].text}</span>
		</>
	),
}));

export function Agents({ previews }: { previews: Record<DocFormat, string> }) {
	const [skill, setSkill] = useState<Skill>("safe-action-middleware");
	const [format, setFormat] = useState<DocFormat>("page");
	const { path, suffix } = FORMATS[format];

	return (
		<section className="agents" id="agents">
			<div className="wrap">
				<h2>Your coding agent can read all of this too</h2>
				<p className="body-text">
					Install the skills and Claude Code, Cursor, Codex or any agent that supports the format will know the current
					API, along with the mistakes to avoid.
				</p>
				<div className="agents-install">
					<div className="install">
						<code>{SKILLS_COMMAND}</code>
						<CopyButton text={SKILLS_COMMAND} />
					</div>
					<div className="skills">
						<RadioGroup
							className="skill-names"
							label="Skills"
							options={SKILL_OPTIONS}
							value={skill}
							onChange={setSkill}
						/>
						<p className="skill-text body-text" aria-live="polite">
							{SKILLS[skill]}
						</p>
					</div>
				</div>
				<div className="doc-formats">
					<div>
						<h3>The docs come as plain text</h3>
						<RadioGroup
							className="format-names"
							label="Ways to read the docs"
							options={FORMAT_OPTIONS}
							value={format}
							onChange={setFormat}
						/>
					</div>
					<div className="preview">
						<div className="preview-head">
							<a href={`${path}${suffix}`}>
								{SITE}
								{path}
								<b>{suffix}</b>
							</a>
							<CopyButton text={`https://${SITE}${path}${suffix}`} />
						</div>
						<pre>{previews[format]}</pre>
					</div>
				</div>
			</div>
		</section>
	);
}
