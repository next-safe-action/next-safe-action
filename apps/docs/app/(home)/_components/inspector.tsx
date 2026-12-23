"use client";

import { useEffect, useLayoutEffect, useRef, useState, type FormEvent } from "react";
import { breakProfile, printValue, quoteName } from "../_lib/print";
import {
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
import { Code } from "./code";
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

const EXPLANATIONS: Record<Outcome, (call: Call) => string> = {
	passed: () => "The schema let both fields through, so your code ran and its return value came back as data",
	rejected: () =>
		"Stopped at the schema, so your code never saw this input, and every message is filed under the field it belongs to",
	signedOut: () => "The middleware threw “Not signed in”, which stays in your server log, and nothing after it ran",
	refused: () => "Your code called returnServerError(), so this message reaches the browser as you wrote it",
	crashed: (call) => `Your server logged “${call.serverLog}”, and the browser only got a generic message`,
	redirected: () => "redirect() works by throwing, so the library lets it through and Next.js opens the other page",
};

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
						<span className="timeline-ms">{step ? formatMs(duration) : running ? "" : "did not run"}</span>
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

export function Inspector() {
	const { profile, setProfile, validProfile, calls, selectedCall, saveCall, selectCall, line } = useLanding();
	const [goal, setGoal] = useState<Outcome | null>(null);
	const isSendingRef = useRef(false);
	const running = selectedCall !== null && isRunning(selectedCall);
	const outcome = selectedCall && !running ? outcomeOf(selectedCall) : null;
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
				<h2>
					Watch <span className="call-name">{quoteName(profile.name)}</span> go through, then try to stop it
				</h2>
				<p className="body-text">
					This is the last call that left this page, with the time every step took. Change a field and run it again, or
					pick another way for it to end.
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
								<span>{selectedCall && statusOf(selectedCall)}</span>
							</div>
							<ul className="branches" data-line="branches">
								{RESULT_KEYS.map((key) =>
									selectedCall && !running && selectedCall.result[key] !== undefined ? (
										<li key={key} className="full" data-line="filled-branch">
											<b>{key}</b>
											<pre>
												<Code>{printValue(selectedCall.result[key])}</Code>
											</pre>
										</li>
									) : (
										<li key={key}>
											<span>{key}</span>
											<span>undefined</span>
										</li>
									)
								)}
								{outcome === "redirected" && (
									<li className="full" data-line="filled-branch">
										<b>redirect</b>
										<pre>/profile</pre>
									</li>
								)}
							</ul>
							<p className="explanation" aria-live="polite">
								{selectedCall && outcome && EXPLANATIONS[outcome](selectedCall)}
							</p>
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
											aria-pressed={way.outcome === outcome}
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
