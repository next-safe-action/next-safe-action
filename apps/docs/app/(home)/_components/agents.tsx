"use client";

import { useState } from "react";
import { Prose } from "./code";
import { CopyButton, RadioGroup } from "./controls";

const SITE = "next-safe-action.dev";
const SKILLS_COMMAND = "npx skills add next-safe-action/skills";

const SKILLS = {
	"safe-action-client":
		"Creating a client, defining actions, validating with Standard Schema and handling server errors",
	"safe-action-middleware":
		"Authentication, authorization, logging, rate limiting, extending `ctx`, and middleware that runs after validation",
	"safe-action-hooks":
		"`useAction` and `useOptimisticAction`, the `status` lifecycle, callbacks, and when to pick `execute` or `executeAsync`",
	"safe-action-forms": "The React Hook Form adapter, native form submission, file uploads and bound arguments in forms",
	"safe-action-validation-errors":
		"`returnValidationErrors()`, formatted and flattened shapes, and custom shapes for your errors",
	"safe-action-advanced": "Bound arguments, metadata schemas, `redirect()` and `notFound()`, and the type utilities",
	"safe-action-testing":
		"Vitest patterns for testing actions, middleware, hooks, validation errors and framework errors",
	"safe-action-better-auth":
		"The `betterAuth()` middleware, typed session context, custom `authorize` callbacks and `unauthorized()`",
	"safe-action-tanstack-query":
		"`mutationOptions()`, handling `ActionMutationError`, optimistic updates and query invalidation",
};
type Skill = keyof typeof SKILLS;
const SKILL_OPTIONS = (Object.keys(SKILLS) as Skill[]).map((value) => ({ value, label: value }));

export type DocFormat = "page" | "index" | "full";

const FORMATS: Record<DocFormat, { title: string; text: string; path: string; suffix: string }> = {
	index: {
		title: "The index",
		text: "Start here: `llms.txt` has a summary and a link to every page",
		path: "/",
		suffix: "llms.txt",
	},
	page: {
		title: "One page",
		text: "Add `.md` to the address of any docs page",
		path: "/docs/guides/middleware",
		suffix: ".md",
	},
	full: {
		title: "Everything",
		text: "`llms-full.txt` has the entire documentation in one file",
		path: "/",
		suffix: "llms-full.txt",
	},
};
const FORMAT_OPTIONS = (Object.keys(FORMATS) as DocFormat[]).map((value) => ({
	value,
	label: (
		<>
			<b>{FORMATS[value].title}</b>
			<span>
				<Prose>{FORMATS[value].text}</Prose>
			</span>
		</>
	),
}));

export function Agents({ previews }: { previews: Record<DocFormat, string> }) {
	const [skill, setSkill] = useState<Skill>("safe-action-middleware");
	const [format, setFormat] = useState<DocFormat>("index");
	const { path, suffix } = FORMATS[format];

	return (
		<section className="agents" id="agents">
			<div className="wrap">
				<h2>Your coding agent can read all of this too</h2>
				<p className="body-text">
					Give your agent <code>llms.txt</code> first. It is the best starting point for this library: a short summary,
					a full example, and links to every docs page in Markdown.
				</p>
				<div className="doc-formats">
					<div>
						<h3>The docs as plain text</h3>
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
				<h3 className="skills-title">Skills for your agent</h3>
				<p className="body-text">
					Claude Code, Cursor, Codex and other agents that support skills can also install these. They teach the current
					API and the mistakes to avoid.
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
							<Prose>{SKILLS[skill]}</Prose>
						</p>
					</div>
				</div>
			</div>
		</section>
	);
}
