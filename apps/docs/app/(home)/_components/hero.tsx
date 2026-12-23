"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { sleep } from "../_lib/geometry";
import { prefersReducedMotion } from "../_lib/media";
import { printValue, quoteName } from "../_lib/print";
import { failedStep, runAction, STEP_NAMES, type Call, type Profile, type StepName } from "../_lib/run-action";
import { Code } from "./code";
import { InstallCommand } from "./install-command";
import { useLanding } from "./landing-provider";

const CODE: Record<StepName, string> = {
	auth: "export const updateProfile = authClient",
	inputSchema: `  .inputSchema(z.object({
    name: z.string().trim().min(2).max(20),
    email: z.email(),
  }))`,
	server: `  .action(async ({ parsedInput, ctx }) => {
    return db.updateUser(ctx.userId, parsedInput);
  });`,
};

function explain(call: Call) {
	if (call.kind === "data") {
		return "Both fields passed the schema, so your code ran, and this result is typed from what it returned";
	}
	const errors = call.result.validationErrors as Partial<Record<keyof Profile, unknown>>;
	if (errors.name && errors.email) return "Neither field passed the schema, so your code never ran";
	if (errors.email) {
		return call.config.email
			? `“${call.config.email}” is not an email address, so your code never ran`
			: "The email is empty, so the schema stopped it and your code never ran";
	}
	const name = String(call.config.name).trim();
	if (!name) return "The name is empty, so the schema stopped it and your code never ran";
	return `${quoteName(name)} is too ${name.length < 2 ? "short" : "long"} for the schema, so your code never ran`;
}

export function Hero() {
	const { profile, setProfile, saveCall, setOpeningCallId, line } = useLanding();
	const [activeStep, setActiveStep] = useState<StepName | null>(null);
	const [answer, setAnswer] = useState<Call | null>(null);
	const [stoppedAt, setStoppedAt] = useState<StepName | null>(null);
	const [isBusy, setIsBusy] = useState(false);
	const isBusyRef = useRef(false);

	const send = async () => {
		if (isBusyRef.current) return null;
		isBusyRef.current = true;
		setIsBusy(true);
		setStoppedAt(null);

		await line.sendRequest();
		const call = await runAction(profile, {
			onChange: ({ steps }) => setActiveStep(steps.find((step) => step.end === null)?.name ?? null),
		});
		const failed = failedStep(call)?.name ?? null;
		if (failed && !prefersReducedMotion()) {
			setActiveStep(failed);
			await sleep(180);
		}
		setActiveStep(null);
		setStoppedAt(failed);
		await line.receiveAnswer();

		setAnswer(call);
		setIsBusy(false);
		isBusyRef.current = false;
		saveCall(call);
		return call;
	};

	// The page opens with one call, so that there is a result to look at.
	const openingRef = useRef(send);
	useEffect(() => {
		const timer = setTimeout(async () => {
			const call = await openingRef.current();
			if (call) setOpeningCallId(call.id);
		}, 350);
		return () => clearTimeout(timer);
	}, [setOpeningCallId]);

	const onSubmit = (event: FormEvent) => {
		event.preventDefault();
		void send();
	};
	const partClass = (step: StepName) => {
		if (step === activeStep) return "code-part now";
		const isSkipped = stoppedAt !== null && STEP_NAMES.indexOf(step) > STEP_NAMES.indexOf(stoppedAt);
		return isSkipped ? "code-part never" : "code-part";
	};

	return (
		<section className="hero">
			<div className="wrap">
				<h1>Type safe, validated Server Actions for Next.js</h1>
				<div className="lead">
					<p className="body-text">
						next-safe-action adds input validation, middleware and typed results to the actions you write, so your
						server code only sees input that passed the schema, and your components know what can come back.
					</p>
					<InstallCommand />
				</div>
				<form className="call" noValidate onSubmit={onSubmit}>
					<div>
						<div className="fields">
							<label htmlFor="name">Your name</label>
							<input
								id="name"
								data-line="name"
								className="field"
								autoComplete="off"
								spellCheck={false}
								maxLength={24}
								value={profile.name}
								onChange={(event) => setProfile({ name: event.target.value })}
							/>
							<label htmlFor="email">Your email</label>
							<input
								id="email"
								data-line="email"
								className="field"
								inputMode="email"
								autoCapitalize="none"
								autoComplete="off"
								spellCheck={false}
								maxLength={60}
								value={profile.email}
								onChange={(event) => setProfile({ email: event.target.value })}
							/>
							<button type="submit" className="btn" data-line="send">
								Send
							</button>
						</div>
						<p className="under">
							Sending runs the real library right here in your browser, then try it again with a single letter or half
							an email
						</p>
					</div>
					<div className="sheet" data-line="code">
						<pre className="wrapping">
							<span className="directive">
								<Code>{'"use server";'}</Code>
							</span>
							{STEP_NAMES.map((step) => (
								<span key={step} className={partClass(step)}>
									<Code>{CODE[step]}</Code>
								</span>
							))}
						</pre>
					</div>
					<div className={isBusy ? "answer busy" : "answer"} data-line="answer" aria-live="polite">
						<pre>{answer && <Code>{printValue(answer.result)}</Code>}</pre>
						<p className="body-text">{answer && explain(answer)}</p>
					</div>
				</form>
			</div>
		</section>
	);
}
