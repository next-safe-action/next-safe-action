import type { ReactNode } from "react";

const KEYWORDS = new Set("export const async await return throw if new import from function".split(" "));
const TOKENS =
	/(\/\/[^\n]*)|("(?:[^"\\]|\\.)*")|([A-Za-z_$][\w$]*)|([{}()[\];,.<>=!?:&|]+)|([^\w"/{}()[\];,.<>=!?:&|$]+|[\s\S])/g;

type TokenClass = "code-comment" | "code-string" | "code-keyword" | "code-punctuation";

/** Splits code into the parts that look different. A part without a class is plain text. */
export function tokenize(code: string): { text: string; className?: TokenClass }[] {
	return [...code.matchAll(TOKENS)].map(([text, comment, string, word, punctuation]) => {
		if (comment) return { text, className: "code-comment" };
		if (string) return { text, className: "code-string" };
		if (word && KEYWORDS.has(word)) return { text, className: "code-keyword" };
		if (punctuation) return { text, className: "code-punctuation" };
		return { text };
	});
}

/** Colours code with weight and grey only. */
export function highlight(code: string): ReactNode[] {
	return tokenize(code).map(({ text, className }, i) =>
		className ? (
			<span key={i} className={className}>
				{text}
			</span>
		) : (
			text
		)
	);
}

/** Text where the parts between backticks are code, for copy that lives in data. */
export function Prose({ children }: { children: string }) {
	return children.split("`").map((part, i) => (i % 2 === 1 ? <code key={i}>{part}</code> : part));
}

/** One line with a hanging indent, so that it stays readable when a narrow column wraps it. */
export function CodeLine({ indent = 0, children }: { indent?: number; children?: ReactNode }) {
	return (
		<span className="line" style={{ paddingLeft: `${indent + 2}ch`, textIndent: "-2ch" }}>
			{children && <span className="line-text">{children}</span>}
		</span>
	);
}

export function Code({ children }: { children: string }) {
	return children.split("\n").map((line, i) => {
		const indent = line.length - line.trimStart().length;
		return (
			<CodeLine key={i} indent={indent}>
				{highlight(line.slice(indent))}
			</CodeLine>
		);
	});
}
