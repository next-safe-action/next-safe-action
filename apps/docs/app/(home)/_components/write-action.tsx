"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import Link from "next/link";
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { clamp, mix } from "../_lib/geometry";
import { isPinned, prefersReducedMotion } from "../_lib/media";
import { firstLetter, printValue } from "../_lib/print";
import { WIRE_GAP } from "../_lib/request-line";
import { runAction, statusOf, type Call, type CallConfig, type Profile, type SchemaLibrary } from "../_lib/run-action";
import { Code, CodeLine, highlight, Prose } from "./code";
import { RadioGroup, Switch } from "./controls";
import { useLanding } from "./landing-provider";

const NAV_HEIGHT = 56;
const STEPS = [
	{ name: "Plain function", next: "Add the schema" },
	{ name: "Schema", next: "Add the middleware" },
	{ name: "Middleware", next: "Check the result type" },
	{ name: "Result", next: "Call it from a form" },
	{ name: "Hook", next: "Start over" },
];
const LAST_STEP = STEPS.length - 1;

const LIBRARIES: Record<SchemaLibrary, { name: string; open: string } & Record<"nameField" | "emailField", string>> = {
	zod: {
		name: "Zod",
		open: "z.object({",
		nameField: "z.string().trim().min(2).max(20),",
		emailField: "z.email(),",
	},
	valibot: {
		name: "Valibot",
		open: "v.object({",
		nameField: "v.pipe(v.string(), v.trim(), v.minLength(2), v.maxLength(20)),",
		emailField: "v.pipe(v.string(), v.email()),",
	},
	yup: {
		name: "Yup",
		open: "yup.object({",
		nameField: "yup.string().trim().min(2).max(20).required(),",
		emailField: "yup.string().email().required(),",
	},
};
const LIBRARY_OPTIONS = (Object.keys(LIBRARIES) as SchemaLibrary[]).map((value) => ({
	value,
	label: LIBRARIES[value].name,
}));

type Input = "valid" | "short" | "number";
type Choices = {
	library: SchemaLibrary;
	plainInput: Input;
	schemaInput: Input;
	isSignedIn: boolean;
	returns: CallConfig["returns"];
};

/** The part of a line that the note explains at a given step. */
type Token = { step: number; text: string };
type FileLine = {
	/** First and last step where the line is in the file. */
	steps: [first: number, last: number];
	/** Steps where the line is what the note talks about. */
	litAt: number[];
	/** Steps where a phone shows the line, which are the ones in `litAt` unless the code needs more to make sense. */
	excerptAt?: number[];
	parts: (string | Token)[];
};

function fileLines(step: number, { library, returns }: Choices): FileLine[] {
	const schema = LIBRARIES[library];
	const hasSession = step >= 2;
	const plain = (...parts: FileLine["parts"]): FileLine => ({ steps: [0, 0], litAt: [0], parts });
	const session = (...parts: FileLine["parts"]): FileLine => ({ steps: [2, LAST_STEP], litAt: [2], parts });
	const action = (litAt: number[], ...parts: FileLine["parts"]): FileLine => ({
		steps: [1, LAST_STEP],
		litAt,
		parts,
	});
	const form = (...parts: FileLine["parts"]): FileLine => ({ steps: [4, LAST_STEP], litAt: [4], parts });
	const body: Token =
		returns === "name" && step >= 3
			? { step: 3, text: "{ saved: parsedInput.name }" }
			: { step: 3, text: `db.updateUser(${hasSession ? "ctx.userId, " : ""}parsedInput)` };

	return [
		plain("export async function updateProfile(", { step: 0, text: "input: Profile" }, ") {"),
		plain("  return db.updateUser(input);"),
		plain("}"),
		session("const authClient = actionClient"),
		session("  .use(async ({ next }) => {"),
		session("    const session = await getSession();"),
		session('    if (!session) throw new Error("Not signed in");'),
		session("    return next({ ctx: { userId: session.userId } });"),
		session("  });"),
		{ ...session(), litAt: [], excerptAt: [2] },
		{
			...action([1], `export const updateProfile = ${hasSession ? "authClient" : "actionClient"}`),
			excerptAt: [1, 2, 3],
		},
		action([1], `  .inputSchema(${schema.open}`),
		action([1], `    name: ${schema.nameField}`),
		action([1], `    email: ${schema.emailField}`),
		action([1], "  }))"),
		action(
			[1, 2, 3],
			"  .action(async ({ ",
			{ step: 1, text: "parsedInput" },
			...(hasSession ? [", ", { step: 2, text: "ctx" }] : []),
			" }) => {"
		),
		action([1, 2, 3], "    return ", body, ";"),
		action([1, 2, 3], "  });"),
		{ ...form(), litAt: [] },
		{ ...form("// profile-form.tsx"), litAt: [], excerptAt: [4] },
		form("const { execute, result, ", { step: 4, text: "status" }, " } ="),
		form("  useAction(updateProfile);"),
	];
}

const indentOf = ({ parts: [opening] }: FileLine) =>
	typeof opening === "string" ? opening.length - opening.trimStart().length : 0;

function LineCode({ line, step }: { line: FileLine; step: number }) {
	const indent = indentOf(line);
	return (
		<CodeLine indent={indent}>
			{line.parts.length > 0 &&
				line.parts.map((part, i) =>
					typeof part === "string" ? (
						<Fragment key={i}>{highlight(i === 0 ? part.slice(indent) : part)}</Fragment>
					) : (
						<span key={i} className={part.step === step ? "file-token on" : "file-token"}>
							{highlight(part.text)}
						</span>
					)
				)}
		</CodeLine>
	);
}

/** The lines that a step is about, with a mark where the file has more of them. */
function Excerpt({ step, choices }: { step: number; choices: Choices }) {
	const lines = fileLines(step, choices).filter(({ steps: [first, last] }) => step >= first && step <= last);
	const isKept = (line: FileLine | undefined) => (line?.excerptAt ?? line?.litAt)?.includes(step) ?? false;
	const start = lines.findIndex(isKept);
	const end = lines.findLastIndex(isKept);

	return (
		<pre>
			{lines.slice(start, end + 1).map((line, i, excerpt) => {
				if (isKept(line)) {
					return (
						<div key={i} className={line.litAt.includes(step) ? "file-line hot" : "file-line"}>
							<LineCode line={line} step={step} />
						</div>
					);
				}
				if (!isKept(excerpt[i - 1])) return null;
				return (
					<div key={i} className="file-line">
						<CodeLine indent={2}>{highlight("// ...")}</CodeLine>
					</div>
				);
			})}
		</pre>
	);
}

function FileLineView({ line, step, isAnimated }: { line: FileLine; step: number; isAnimated: boolean }) {
	const [first, last] = line.steps;
	const isShown = step >= first && step <= last;
	const classes = [
		"file-line",
		isShown && "in",
		isShown && line.litAt.includes(step) && "hot",
		isShown && isAnimated && "typed",
	];

	return (
		<div className={classes.filter(Boolean).join(" ")} inert={!isShown}>
			<div>
				<LineCode line={line} step={step} />
			</div>
		</div>
	);
}

const NOTES: { type: (choices: Choices) => string; title: string; text: string; link: [href: string, text: string] }[] =
	[
		{
			type: () => "input: Profile",
			title: "This type is gone once the code runs",
			text: "Anyone can send a request to a Server Action, and TypeScript types don't exist at runtime. Nothing checks `input` here, so invalid data goes straight to the database.",
			link: ["/docs/introduction", "Read the introduction"],
		},
		{
			type: () => "parsedInput: { name: string; email: string }",
			title: "Schema validation comes before your code",
			text: "Your server code runs only if the input passes the schema. `parsedInput` gets its type from that schema, and you can use any library that supports Standard Schema.",
			link: ["/docs/concepts/input-validation", "Read about validation"],
		},
		{
			type: () => "ctx: { userId: string }",
			title: "Middleware has auth session information",
			text: "The middleware reads the session and passes `userId` to `next()`, so your action finds it in `ctx`, fully typed. Without a session it throws, and your action never runs. Every action built on `authClient` gets the same check.",
			link: ["/docs/guides/middleware", "Read about middleware"],
		},
		{
			type: ({ returns }) =>
				returns === "name" ? "data?: { saved: string }" : "data?: { id: string; name: string; email: string }",
			title: "The result type is inferred",
			text: "The type of `data` comes from what your action returns. Change the return value, and TypeScript updates the type in every component that uses the action.",
			link: ["/docs/concepts/action-result", "Read about the result"],
		},
		{
			type: () => "status: HookActionStatus",
			title: "Pass the action to the client hook",
			text: "`useAction` gives you an `execute` function, the typed `result` and the current `status`. You can use `status` to disable the button or show a spinner while the action runs.",
			link: ["/docs/guides/hooks", "Read about the hooks"],
		},
	];

const STATUSES = ["idle", "executing", "hasSucceeded", "hasErrored", "hasNavigated"] as const;

/** What the function without a schema does, which is to save anything. */
const saveAnything = async (input: unknown) => input;

/** For the steps after the session, which do not show the switch that signs the visitor out. */
const SIGNED_OUT = "You signed out earlier, so your code does not run";

type Output = { step: number; value: unknown; text?: string };

/** The control of the current step, wired to a real call. */
function useOutput(step: number, choices: Choices, validProfile: Profile) {
	const [output, setOutput] = useState<Output | null>(null);
	const [hookCall, setHookCall] = useState<Call | null>(null);
	const { library, plainInput, schemaInput, isSignedIn, returns } = choices;
	const { name, email } = validProfile;

	useEffect(() => {
		let isStale = false;
		const valueOf = (input: Input) => (input === "number" ? 42 : input === "short" ? firstLetter(name) : name);

		const run = async (): Promise<Output | null> => {
			if (step === 0) {
				const value = await saveAnything({ name: valueOf(plainInput), email });
				const text = plainInput === "valid" ? "Saved without any check" : "Saved, even though the name is a number";
				return { step, value, text };
			}
			if (step === 1) {
				const call = await runAction({ name: valueOf(schemaInput), email, library }, { pace: 0 });
				const text =
					call.kind !== "data"
						? "Nothing was saved, and the caller gets the validation errors"
						: schemaInput === "number"
							? "Yup converts 42 to a string by default, so it passed"
							: "The input passed, so your code ran";
				return { step, value: call.result, text };
			}
			if (step === 2) {
				const call = await runAction({ name, email, library, isSignedIn }, { pace: 0 });
				const text = isSignedIn
					? "Your code reads `u_1` from `ctx.userId`"
					: "The original error message stays on the server";
				return { step, value: call.result, text };
			}
			if (step === 3) {
				const call = await runAction({ name, email, library, isSignedIn, returns }, { pace: 0 });
				return { step, value: call.result, text: isSignedIn ? undefined : SIGNED_OUT };
			}
			return null;
		};

		setHookCall(null);
		void run().then((next) => {
			if (!isStale) setOutput(next);
		});
		return () => {
			isStale = true;
		};
	}, [step, library, plainInput, schemaInput, isSignedIn, returns, name, email]);

	const save = () => {
		if (hookCall?.duration === null) return;
		void runAction({ name, email, library, isSignedIn, returns }, { pace: 2.6, onChange: setHookCall });
	};
	return { output: output?.step === step ? output : null, hookCall, save };
}

function Note({
	step,
	choices,
	onChoose,
	isExcerpt = false,
	isLive = true,
}: {
	step: number;
	choices: Choices;
	onChoose: (changes: Partial<Choices>) => void;
	/** Shows the code of the step too, for the phone layout, where there is no file next to the note. */
	isExcerpt?: boolean;
	isLive?: boolean;
}) {
	const { validProfile } = useLanding();
	const { output, hookCall, save } = useOutput(step, choices, validProfile);
	const note = NOTES[step]!;
	const [href, linkText] = note.link;

	const valid = { value: "valid" as Input, label: validProfile.name };
	const number = { value: "number" as Input, label: "42" };
	const controls: ReactNode[] = [
		<RadioGroup
			key="plain-input"
			className="segmented"
			label="What to send"
			options={[valid, number]}
			value={choices.plainInput}
			onChange={(plainInput) => onChoose({ plainInput })}
		/>,
		<Fragment key="schema">
			<RadioGroup
				className="segmented"
				label="Validation library"
				options={LIBRARY_OPTIONS}
				value={choices.library}
				onChange={(library) => onChoose({ library })}
			/>
			<RadioGroup
				className="segmented"
				label="What to send"
				options={[valid, { value: "short", label: firstLetter(validProfile.name) }, number]}
				value={choices.schemaInput}
				onChange={(schemaInput) => onChoose({ schemaInput })}
			/>
		</Fragment>,
		<Switch key="session" isOn={choices.isSignedIn} onChange={(isSignedIn) => onChoose({ isSignedIn })}>
			{choices.isSignedIn ? "Signed in" : "Signed out"}
		</Switch>,
		<RadioGroup
			key="returns"
			className="segmented"
			label="What to return"
			options={[
				{ value: "user", label: "The user" },
				{ value: "name", label: "Only the name" },
			]}
			value={choices.returns}
			onChange={(returns) => onChoose({ returns })}
		/>,
		<button key="save" type="button" className="btn small" onClick={save}>
			Save
		</button>,
	];
	const status = hookCall ? statusOf(hookCall) : "idle";
	const type = <div className="type">{highlight(note.type(choices))}</div>;

	return (
		<div key={step} className="note-body">
			{!isExcerpt && type}
			<h3 data-line={isExcerpt ? "checkpoint" : undefined}>{note.title}</h3>
			<p className="body-text">
				<Prose>{note.text}</Prose>{" "}
				<Link className="doc-link" href={href}>
					{linkText}
				</Link>
			</p>
			<div className="note-controls">{controls[step]}</div>
			{isExcerpt && (
				<div className="sheet">
					<Excerpt step={step} choices={choices} />
					{type}
				</div>
			)}
			<div className="output" aria-live={isLive ? "polite" : "off"}>
				{step === LAST_STEP ? (
					<>
						<div className="status">
							{STATUSES.map((name) => (
								<span key={name} className={name === status ? "on" : undefined}>
									{name}
								</span>
							))}
						</div>
						<pre>
							<Code>{printValue(hookCall?.result ?? {})}</Code>
						</pre>
						{!choices.isSignedIn && <p>{SIGNED_OUT}</p>}
					</>
				) : (
					output && (
						<>
							<pre>
								<Code>{printValue(output.value)}</Code>
							</pre>
							{output.text && (
								<p>
									<Prose>{output.text}</Prose>
								</p>
							)}
						</>
					)
				)}
			</div>
		</div>
	);
}

export function WriteAction() {
	const { line } = useLanding();
	const [step, setStep] = useState(0);
	const [hasMoved, setHasMoved] = useState(false);
	const [hasChosen, setHasChosen] = useState(false);
	const [choices, setChoices] = useState<Choices>({
		library: "zod",
		plainInput: "number",
		schemaInput: "number",
		isSignedIn: true,
		returns: "user",
	});
	const sectionRef = useRef<HTMLElement>(null);
	const stageRef = useRef<HTMLDivElement>(null);
	const columnRef = useRef<HTMLDivElement>(null);
	const fileRef = useRef<HTMLDivElement>(null);
	const noteRef = useRef<HTMLDivElement>(null);
	const wireRef = useRef<SVGPathElement>(null);
	const railRef = useRef<SVGGElement>(null);

	const goTo = useCallback((next: number) => {
		setStep(next);
		if (next !== 0) setHasMoved(true);
	}, []);

	/** Draws the wire from the rail to the type in the note, above the code. */
	const drawWire = useCallback(() => {
		const stage = stageRef.current;
		const file = fileRef.current;
		const type = noteRef.current?.querySelector(".type");
		if (!stage || !file || !type) return;

		const origin = stage.getBoundingClientRect();
		const y = Math.round(file.getBoundingClientRect().top - origin.top) - WIRE_GAP;
		const endX = type.getBoundingClientRect().left - origin.left + 1;
		stage.style.setProperty("--rail-x", `${line.railX}px`);
		wireRef.current?.setAttribute("d", `M${line.railX} ${y}L${endX} ${y}`);
	}, [line]);

	useLayoutEffect(drawWire, [step, choices, drawWire]);
	useEffect(() => line.subscribe(drawWire), [line, drawWire]);

	// The end of the line moves with the scroll position, and every checkpoint it passes opens a step.
	useEffect(
		() =>
			line.followStage(({ y, first, last, isPinned: isStagePinned }) => {
				const stage = stageRef.current;
				const rail = railRef.current;
				if (!stage || !rail) return;
				const checkpoints = STEPS.map((_, i) => mix(first, last, i / STEPS.length));
				stage.toggleAttribute("data-reached", y >= first - 1);
				if (!isStagePinned) return;

				const x = line.railX;
				const end = clamp(y, 0, stage.offsetHeight);
				rail.querySelector("path")!.setAttribute("d", `M${x} 0L${x} ${end}`);
				rail.querySelectorAll(".checkpoint").forEach((checkpoint, i) => {
					checkpoint.setAttribute("cx", String(x));
					checkpoint.setAttribute("cy", String(checkpoints[i]));
					checkpoint.toggleAttribute("data-reached", y >= checkpoints[i]! - 1);
				});
				const dot = rail.querySelector(".mark")!;
				dot.setAttribute("cx", String(x));
				dot.setAttribute("cy", String(y));
				dot.toggleAttribute("data-hidden", y <= -8 || y >= stage.offsetHeight + 8);
				goTo(
					clamp(
						checkpoints.findLastIndex((checkpoint) => y >= checkpoint - 1),
						0,
						LAST_STEP
					)
				);
			}),
		[goTo, line]
	);

	const choose = (changes: Partial<Choices>) => {
		setHasChosen(true);
		setChoices((current) => ({ ...current, ...changes }));
	};

	/** On a pinned stage the scroll position decides the step, so this scrolls there. */
	const jumpTo = (next: number) => {
		const section = sectionRef.current;
		const stage = stageRef.current;
		if (!section || !stage || !isPinned()) {
			goTo(next);
			return;
		}
		const room = section.offsetHeight - stage.offsetHeight;
		const top = section.getBoundingClientRect().top + window.scrollY - NAV_HEIGHT;
		const isFar = Math.abs(next - step) > 1;
		window.scrollTo({
			top: top + (room * (next + 0.5)) / STEPS.length,
			behavior: isFar || prefersReducedMotion() ? "instant" : "smooth",
		});
	};

	return (
		<section className="write" ref={sectionRef} data-line="write" aria-label="Write the action">
			<div className="stage" data-line="stage" ref={stageRef}>
				{/* Covers the line of the page, which would tremble on a stage that is pinned. */}
				<div className="stage-rail" />
				<svg aria-hidden="true">
					<path ref={wireRef} className="wire" pathLength={1} />
					<g ref={railRef} className="rail">
						<path />
						{STEPS.map(({ name }) => (
							<circle key={name} className="checkpoint" r={4} />
						))}
						<circle className="mark" r={7} />
					</g>
				</svg>
				<div className="wrap" ref={columnRef}>
					<div className="file" data-line="file" ref={fileRef}>
						<div>
							{fileLines(step, choices).map((fileLine, i) => (
								<FileLineView key={i} line={fileLine} step={step} isAnimated={hasMoved} />
							))}
						</div>
						<button
							type="button"
							className={step === LAST_STEP ? "btn small hollow grow" : "btn small grow"}
							onClick={() => jumpTo((step + 1) % STEPS.length)}
						>
							{STEPS[step]!.next}
							{step === LAST_STEP ? <ArrowUp aria-hidden="true" /> : <ArrowDown aria-hidden="true" />}
						</button>
					</div>
					<div className="note" ref={noteRef}>
						<Note step={step} choices={choices} onChoose={choose} />
					</div>
					<ul className="steps">
						{STEPS.map(({ name }, i) => (
							<li key={name}>
								<button type="button" aria-current={i === step ? "step" : undefined} onClick={() => jumpTo(i)}>
									{name}
								</button>
							</li>
						))}
					</ul>
				</div>
			</div>
			{/* A phone has no room for the file next to its notes, so the steps follow each other down the line. */}
			<ol className="flow">
				{STEPS.map(({ name }, i) => (
					<li key={name}>
						<Note step={i} choices={choices} onChoose={choose} isExcerpt isLive={hasChosen} />
					</li>
				))}
			</ol>
		</section>
	);
}
