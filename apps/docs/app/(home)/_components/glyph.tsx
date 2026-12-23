import type { ReactNode } from "react";
import type { CallKind } from "../_lib/run-action";

/** One small shape for every way a call can stand. */
const SHAPES: Record<CallKind | "pending" | "untried", ReactNode> = {
	data: <circle cx="8" cy="8" r="6.7" fill="currentColor" />,
	validationErrors: (
		<>
			<circle cx="8" cy="8" r="6" />
			<path d="M4.8 8h6.4" />
		</>
	),
	serverError: (
		<>
			<circle cx="8" cy="8" r="6" />
			<path d="m5.8 5.8 4.4 4.4m0-4.4-4.4 4.4" />
		</>
	),
	navigation: <path d="M8.5 2H8a6 6 0 1 0 6 6v-.5M8 8l6-6M10 2h4v4" />,
	pending: <circle className="spin" cx="8" cy="8" r="6" strokeDasharray="3.1 3.18" />,
	untried: <circle cx="8" cy="8" r="6" strokeDasharray="1.6 2.17" />,
};

export function Glyph({ shape }: { shape: keyof typeof SHAPES }) {
	return (
		<svg
			className="glyph"
			viewBox="0 0 16 16"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.5"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
		>
			{SHAPES[shape]}
		</svg>
	);
}
