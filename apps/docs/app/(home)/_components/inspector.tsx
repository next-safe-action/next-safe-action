"use client";

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { breakProfile, printValue } from "../_lib/print";
import {
	DATABASE_ERROR,
	DEFAULT_CONFIG,
	isRunning,
	outcomeOf,
	RESULT_KEYS,
	runAction,
	STEP_NAMES,
	statusOf,
	timeScale,
	type Call,
	type CallConfig,
	type CallKind,
	type Outcome,
	type Profile,
} from "../_lib/run-action";
import { Code, Prose } from "./code";
import { NO_AUTOFILL, RadioGroup } from "./controls";
import { Glyph } from "./glyph";
import { useLanding } from "./landing-provider";

const WAYS: { outcome: Outcome; label: string; kind: CallKind; config: Partial<CallConfig> }[] = [
	{ outcome: "passed", label: "Fill it in properly", kind: "data", config: {} },
	{ outcome: "rejected", label: "Break both fields", kind: "validationErrors", config: {} },
	{ outcome: "signedOut", label: "Sign out first", kind: "serverError", config: { isSignedIn: false } },
	{ outcome: "refused", label: "Refuse on purpose", kind: "serverError", config: { server: "refuse" } },
	{ outcome: "crashed", label: "Lose the database", kind: "serverError", config: { server: "crash" } },
	{ outcome: "redirected", label: "Redirect from the action", kind: "navigation", config: { server: "redirect" } },
];

const EXPLANATIONS: Record<Outcome, string> = {
	passed: "Both fields passed the schema, so your code ran and its return value came back as `data`",
	rejected:
		"The input failed validation, so your code never ran, and `validationErrors` has the messages for each field",
	signedOut: "The middleware threw “Not signed in”, which stays in your server log, and nothing after it ran",
	refused: "Your code called `returnServerError()`, so this message reaches the browser as you wrote it",
	crashed: `Your server logged “${DATABASE_ERROR}”, and the browser only got a generic message`,
	redirected: "`redirect()` works by throwing, so the library lets it through and Next.js opens the other page",
};

/** The longest results that the inspector can show. Which one is taller depends on where the column wraps them. */
const LONGEST_RESULTS: Call["result"][] = [
	"Too small: expected string to have >=2 characters",
	"Too big: expected string to have <=20 characters",
].map((message) => ({
	validationErrors: { name: { _errors: [message] }, email: { _errors: ["Invalid email address"] } },
}));

const formatMs = (ms: number) => (ms >= 10 ? `${Math.round(ms)} ms` : `${ms.toFixed(1)} ms`);

function Timeline({ call }: { call: Call }) {
	const [, repaint] = useState(0);
	const running = isRunning(call);

	useEffect(() => {
		if (!running) return;
		let frame = requestAnimationFrame(function tick() {
			repaint((count) => count + 1);
			frame = requestAnimationFrame(tick);
		});
		return () => cancelAnimationFrame(frame);
	}, [running]);

	const scale = timeScale(call);
	const now = call.duration ?? performance.now() - call.startedAt;

	return (
		<div className="timeline">
			{STEP_NAMES.map((name) => {
				const step = call.steps.find((other) => other.name === name);
				const duration = step ? (step.end ?? now) - step.start : 0;
				return (
					<div key={name} className={!step && !running ? "timeline-row never" : "timeline-row"}>
						<span className={name === "server" ? "timeline-label plain" : "timeline-label"}>
							{name === "server" ? "your code" : name}
						</span>
						<span className="timeline-track">
							{step && (
								<i
									className={`bar ${name}`}
									style={{ left: `${(step.start / scale) * 100}%`, width: `${(duration / scale) * 100}%` }}
								/>
							)}
						</span>
						<span className="timeline-ms">
							{step ? formatMs(duration) : running ? <i className="skeleton" /> : "did not run"}
						</span>
					</div>
				);
			})}
			<div className="timeline-row timeline-scale">
				<span />
				<span className="timeline-track" data-line="ticks">
					{Array.from({ length: scale / 100 + 1 }, (_, i) => (
						<u key={i} style={{ left: `${(i * 10000) / scale}%` }}>
							{i * 100}
						</u>
					))}
				</span>
				<span className="timeline-ms">ms</span>
			</div>
		</div>
	);
}

/** The parts of a result, where the one that was filled takes the height that the others leave. */
function Branches({ result, hasRedirected = false }: { result: Call["result"]; hasRedirected?: boolean }) {
	return (
		<>
			{RESULT_KEYS.map((key) =>
				result[key] !== undefined ? (
					<li key={key} className="full" data-line="filled-branch">
						<b>{key}</b>
						<pre>
							<Code>{printValue(result[key])}</Code>
						</pre>
					</li>
				) : (
					<li key={key}>
						<span>{key}</span>
						<span>undefined</span>
					</li>
				)
			)}
			{hasRedirected && (
				<li className="full" data-line="filled-branch">
					<b>redirect</b>
					<pre>
						<Code>/profile</Code>
					</pre>
				</li>
			)}
		</>
	);
}

export function Inspector() {
	const { profile, setProfile, validProfile, calls, selectedCall, saveCall, selectCall, line } = useLanding();
	const [goal, setGoal] = useState<Outcome | null>(null);
	const isSendingRef = useRef(false);
	const running = selectedCall !== null && isRunning(selectedCall);
	// While a call runs, the answer before it stays in place as a skeleton, so that nothing on the page moves.
	const [answeredCall, setAnsweredCall] = useState(selectedCall);
	if (selectedCall && !running && selectedCall !== answeredCall) setAnsweredCall(selectedCall);
	const outcome = answeredCall && outcomeOf(answeredCall);
	const seen = new Set(calls.filter((call) => !isRunning(call)).map(outcomeOf));

	useLayoutEffect(() => {
		if (selectedCall) line.inspect(selectedCall);
	}, [selectedCall, line]);

	const send = async (config: Partial<CallConfig> & Profile, nextGoal: Outcome | null) => {
		if (isSendingRef.current) return;
		isSendingRef.current = true;
		setGoal(nextGoal);
		setProfile({ name: config.name, email: config.email });
		await runAction(config, { pace: 1.35, onChange: saveCall });
		setGoal(null);
		isSendingRef.current = false;
	};
	const onSubmit = (event: FormEvent) => {
		event.preventDefault();
		void send({ ...(selectedCall?.config ?? DEFAULT_CONFIG), ...profile }, null);
	};

	return (
		<section className="slab inverted" id="inspector" data-line="inspector">
			<div className="wrap">
				<h2>See what happens on every call</h2>
				<p className="body-text">
					This is the last action call from this page, with the time each step took. Change the name or the email and
					run it again, or choose a different outcome to see what the action returns.
				</p>
				<div className="inspector-grid">
					<div>
						<RadioGroup
							className="tabs"
							label="Calls you sent"
							value={String(selectedCall?.id)}
							options={calls.slice(-5).map((call) => ({
								value: String(call.id),
								label: (
									<>
										<Glyph shape={call.kind ?? "pending"} />
										{String(call.config.name).trim() || "empty"}
									</>
								),
							}))}
							onChange={(id) => {
								const call = calls.find((other) => String(other.id) === id);
								if (!call || isSendingRef.current) return;
								setProfile({ name: String(call.config.name), email: call.config.email });
								selectCall(call);
							}}
						/>
						<form className="call-form" noValidate onSubmit={onSubmit}>
							<span className="signature">
								{'updateProfile({\n  name: "'}
								<input
									aria-label="Name to send"
									{...NO_AUTOFILL}
									spellCheck={false}
									maxLength={24}
									size={Math.max(1, profile.name.length)}
									value={profile.name}
									onChange={(event) => setProfile({ name: event.target.value })}
								/>
								{'",\n  email: "'}
								<input
									aria-label="Email to send"
									inputMode="email"
									autoCapitalize="none"
									{...NO_AUTOFILL}
									spellCheck={false}
									maxLength={60}
									size={Math.max(1, profile.email.length)}
									value={profile.email}
									onChange={(event) => setProfile({ email: event.target.value })}
								/>
								{'",\n})'}
							</span>
							<button type="submit" className="btn small">
								Run again
							</button>
						</form>
						{selectedCall ? <Timeline call={selectedCall} /> : <div className="timeline empty" />}
					</div>
					<div className="after">
						<div>
							<div className="panel-head">
								<span>Result</span>
								<span>{selectedCall && <code>{statusOf(selectedCall)}</code>}</span>
							</div>
							{/* The hidden copies share a cell with what is visible, and give it the height of the tallest one. */}
							<div className={running ? "answer-room pending" : "answer-room"} aria-busy={running}>
								<ul className="branches" data-line="branches">
									{answeredCall && <Branches result={answeredCall.result} hasRedirected={outcome === "redirected"} />}
								</ul>
								{LONGEST_RESULTS.map((result, i) => (
									<ul key={i} className="branches sizer" aria-hidden="true">
										<Branches result={result} />
									</ul>
								))}
							</div>
							<div className={running ? "answer-room explanation pending" : "answer-room explanation"}>
								<p aria-live="polite" aria-busy={running}>
									{/* The key makes screen readers read the same text again after another call. */}
									{answeredCall && outcome && (
										<span key={answeredCall.id}>
											<Prose>{EXPLANATIONS[outcome]}</Prose>
										</span>
									)}
								</p>
								{Object.entries(EXPLANATIONS).map(([key, text]) => (
									<p key={key} className="sizer" aria-hidden="true">
										<Prose>{text}</Prose>
									</p>
								))}
							</div>
						</div>
						<div className="ways-panel">
							<div className="panel-head">
								<span>Ways a call can end</span>
							</div>
							<ul className="ways" data-line="ways">
								{WAYS.map((way) => (
									<li key={way.outcome}>
										<button
											type="button"
											aria-pressed={way.outcome === (goal ?? outcome)}
											onClick={() => {
												const next = way.outcome === "rejected" ? breakProfile(validProfile) : validProfile;
												void send({ ...way.config, ...next }, way.outcome);
											}}
										>
											<Glyph shape={goal === way.outcome ? "pending" : seen.has(way.outcome) ? way.kind : "untried"} />
											<span>{way.label}</span>
										</button>
									</li>
								))}
							</ul>
						</div>
					</div>
					<p className="honest">
						The server part runs in your browser here, using the same library you install, with some delay added so you
						can follow it.
					</p>
				</div>
			</div>
		</section>
	);
}
