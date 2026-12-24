import type { CSSProperties, ReactNode } from "react";

/*
 * The diagrams of the docs. They are HTML and not images, so they follow the theme of the page, use its fonts, and change their layout on a phone instead of
 * getting smaller. Screen readers get only `alt`. It is also all that the Markdown version of a page has, so it has to describe the whole diagram.
 */
type DiagramProps = { alt: string };

function Diagram({ alt, name, children }: DiagramProps & { name: string; children: ReactNode }) {
	return (
		<div role="img" aria-label={alt} className="diagram not-prose">
			<div className={`diagram-${name}`}>{children}</div>
		</div>
	);
}

/** A panel with a title, its code, and a few words about it. The one with `strong` is the code that the reader writes. */
function Node({
	title,
	code,
	strong,
	className = "",
	children,
}: {
	title?: ReactNode;
	code?: string;
	strong?: boolean;
	className?: string;
	children?: ReactNode;
}) {
	return (
		<div className={`diagram-node ${strong ? "diagram-strong" : ""} ${className}`}>
			{title && <b>{title}</b>}
			{code && <code>{code}</code>}
			{children}
		</div>
	);
}

/** Points to the right, or down when the diagram is narrow. With `back` it points the other way. */
function Arrow({
	label,
	back,
	down,
	className = "",
}: {
	label?: string;
	back?: boolean;
	down?: boolean;
	className?: string;
}) {
	return (
		<span className={`diagram-arrow ${back ? "diagram-back" : ""} ${down ? "diagram-down" : ""} ${className}`}>
			{label && <span>{label}</span>}
		</span>
	);
}

/** The network between the client and the server, which the arrows go across. */
function Network({ up, down, children }: { up: string; down: string; children: ReactNode }) {
	return (
		<div className="diagram-network">
			{children}
			<small>
				<span>{up}</span>
				<span>{down}</span>
			</small>
		</div>
	);
}

export function ActionLifecycleDiagram({ alt }: DiagramProps) {
	const failure = <p>A step that fails skips the ones after it, and its error becomes the result</p>;

	return (
		<Diagram alt={alt} name="lifecycle">
			<div className="diagram-lane">
				<Node title="Action call" />
				<div className="diagram-wide">
					{failure}
					<Node title="Result" />
				</div>
			</div>
			<Network up="Client" down="Server">
				<Arrow down />
				<Arrow down back className="diagram-wide" />
			</Network>
			<div className="diagram-lane">
				<Node title="Middleware" code="use()" />
				<Arrow />
				<Node title="Validate input" code="inputSchema()" />
				<Arrow />
				<Node title="Validated middleware" code="useValidated()" />
				<Arrow />
				<Node title="Server code" code="action()" strong />
				<Arrow />
				<Node title="Validate output" code="outputSchema()" />
			</div>
			<div className="diagram-narrow">
				<Network up="Server" down="Client">
					<Arrow down />
				</Network>
				<Node title="Result" />
				{failure}
			</div>
		</Diagram>
	);
}

export function MiddlewareLayersDiagram({ alt }: DiagramProps) {
	return (
		<Diagram alt={alt} name="layers">
			<div className="diagram-layer">
				<p>
					<b>Logging</b> <code>const start = Date.now()</code>
				</p>
				<Arrow down label="next()" />
				<div className="diagram-layer">
					<p>
						<b>Auth</b> <code>await getSession()</code>
					</p>
					<Arrow down label="next({ ctx })" />
					<Node title="Server code" code="return { ... }" strong />
					<Arrow down label="result" />
					<p>
						<b>Auth</b> <span>passes the result on</span>
					</p>
				</div>
				<Arrow down label="result" />
				<p>
					<b>Logging</b> <code>console.log(Date.now() - start)</code>
				</p>
			</div>
		</Diagram>
	);
}

export function ErrorTypesDiagram({ alt }: DiagramProps) {
	return (
		<Diagram alt={alt} name="errors">
			<Node title="Action errors" />
			<div className="diagram-branches">
				<Node title="Validation errors">
					<ul>
						<li>The input does not match the schema</li>
						<li>
							<code>returnValidationErrors()</code>
						</li>
					</ul>
					<Arrow down />
					<code className="diagram-end">result.validationErrors</code>
				</Node>
				<Node title="Server errors">
					<ul>
						<li>
							Any other error, after <code>handleServerError()</code>
						</li>
						<li>
							<code>returnServerError()</code>, as it is
						</li>
					</ul>
					<Arrow down />
					<code className="diagram-end">result.serverError</code>
				</Node>
				<Node title="Framework errors">
					<ul>
						<li>
							<code>redirect()</code>
						</li>
						<li>
							<code>notFound()</code>
						</li>
						<li>
							<code>forbidden()</code>
						</li>
						<li>
							<code>unauthorized()</code>
						</li>
					</ul>
					<Arrow down />
					<span className="diagram-end">Next.js navigates</span>
				</Node>
			</div>
		</Diagram>
	);
}

export function ClientHierarchyDiagram({ alt }: DiagramProps) {
	const clients = [
		{ name: "actionClient", adds: "Handles server errors", ctx: "{}", action: "getPublicData" },
		{ name: "authClient", adds: "Needs a session", ctx: "{ user }", action: "updateProfile" },
		{ name: "adminClient", adds: "Needs the admin role", ctx: "{ user, isAdmin }", action: "deleteUser" },
	];

	return (
		<Diagram alt={alt} name="clients">
			{clients.map(({ name, adds, ctx, action }, index) => (
				<div key={name} className="diagram-client" style={{ "--column": index * 2 + 1 } as CSSProperties}>
					{index > 0 && <Arrow label=".use()" />}
					<Node title={name}>
						<span>{adds}</span>
						<code>ctx: {ctx}</code>
					</Node>
					<Arrow down label=".action()" className="diagram-to-action" />
					<Node title={action} strong />
				</div>
			))}
		</Diagram>
	);
}

export function ExecutionMethodDiagram({ alt }: DiagramProps) {
	return (
		<Diagram alt={alt} name="methods">
			<Node className="diagram-question">Does the form have to work without JavaScript?</Node>
			<Arrow label="yes" />
			<Node title="Form action" code="<form action={dispatch}>" />
			<Arrow down label="no" className="diagram-no" />
			<Node className="diagram-question">Does the UI show the status, run callbacks or update optimistically?</Node>
			<Arrow label="yes" />
			<Node title="useAction and the other hooks" code="execute(input)" />
			<Arrow down label="no" className="diagram-no" />
			<Node title="Direct call" code="await greetUser(input)" />
		</Diagram>
	);
}

export function HookStatusDiagram({ alt }: DiagramProps) {
	return (
		<Diagram alt={alt} name="status">
			<Node title="idle" />
			<Arrow label="execute()" />
			<Node title="executing" />
			<div className="diagram-again">
				<Arrow back label="execute()" />
			</div>
			<Arrow down back label="reset()" />
			<Arrow down />
			<div className="diagram-outcomes">
				<Node title="hasSucceeded">
					<span>The action returned its data</span>
				</Node>
				<Node title="hasErrored">
					<span>Validation, server or thrown error</span>
				</Node>
				<Node title="hasNavigated">
					<span>Redirect, not found and so on</span>
				</Node>
			</div>
		</Diagram>
	);
}

export function MiddlewareFlowDiagram({ alt }: DiagramProps) {
	const steps = [
		{ title: "Logging", code: "use()", before: "Start the timer", after: "Log the duration" },
		{ title: "Auth", code: "use()", before: "Check the session", after: "Pass the result on" },
		{ title: "Validated", code: "useValidated()", before: "Check the valid input", after: "Pass the result on" },
	];

	return (
		<Diagram alt={alt} name="flow">
			{steps.map(({ title, code, before, after }) => (
				<div key={title} className="diagram-step">
					<Node title={title} code={code}>
						<span>{before}</span>
						<span>{after}</span>
					</Node>
					<div className="diagram-both">
						<Arrow label="next()" />
						<Arrow back label="result" />
					</div>
				</div>
			))}
			<Node title="Server code" code="action()" strong>
				<span>Run and return the data</span>
			</Node>
		</Diagram>
	);
}
