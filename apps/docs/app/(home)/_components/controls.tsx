"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { prefersReducedMotion } from "../_lib/media";

/** How much of the next option stays visible at the edge of a group that scrolls. */
const PEEK = 28;
const ARROW_STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/**
 * Keeps browsers and password managers away from the demo fields. Most password managers ignore `autocomplete="off"`, so
 * 1Password, LastPass, Dashlane and Proton Pass each need their own attribute. An id such as "email" would also attract them.
 *
 * Bitwarden can still show its icon: `data-bwignore` only works when the user has turned that on, and otherwise the word
 * "email" near a field is enough. Only another input type would stop it, at the expense of screen reader users.
 */
export const NO_AUTOFILL = {
	"autoComplete": "off",
	"data-1p-ignore": "true",
	"data-lpignore": "true",
	"data-bwignore": "true",
	"data-form-type": "other",
	"data-protonpass-ignore": "true",
};

type RadioOption<Value extends string> = {
	value: Value;
	label: ReactNode;
	/** Needed when the label has no text. */
	ariaLabel?: string;
	style?: CSSProperties;
};

/** A radio group with one tab stop, where the arrow keys move the choice. */
export function RadioGroup<Value extends string>({
	label,
	options,
	value,
	onChange,
	className,
	optionClassName,
	children,
}: {
	label: string;
	options: readonly RadioOption<Value>[];
	value: Value;
	onChange: (value: Value) => void;
	className?: string;
	optionClassName?: string;
	/** Decoration that sits next to the options. */
	children?: ReactNode;
}) {
	const groupRef = useRef<HTMLDivElement>(null);

	// Brings the choice into view in a group that is wider than its room, and leaves the page where it is.
	useEffect(() => {
		const group = groupRef.current;
		const checked = group?.querySelector('[aria-checked="true"]');
		if (!group || !checked) return;
		const room = group.getBoundingClientRect();
		const box = checked.getBoundingClientRect();
		const before = box.left - PEEK - room.left;
		const after = box.right + PEEK - room.right;
		const left = before < 0 ? before : Math.max(0, after);
		if (left !== 0) group.scrollBy({ left, behavior: prefersReducedMotion() ? "instant" : "smooth" });
	}, [value]);

	const onKeyDown = (event: KeyboardEvent) => {
		const step = ARROW_STEPS[event.key];
		if (!step) return;
		event.preventDefault();
		const current = options.findIndex((option) => option.value === value);
		const index = (current + step + options.length) % options.length;
		onChange(options[index]!.value);
		groupRef.current?.querySelectorAll<HTMLElement>('[role="radio"]')[index]?.focus({ preventScroll: true });
	};

	return (
		<div ref={groupRef} className={className} role="radiogroup" aria-label={label} onKeyDown={onKeyDown}>
			{children}
			{options.map((option) => (
				<button
					key={option.value}
					type="button"
					role="radio"
					className={optionClassName}
					style={option.style}
					aria-label={option.ariaLabel}
					aria-checked={option.value === value}
					tabIndex={option.value === value ? 0 : -1}
					onClick={() => onChange(option.value)}
				>
					{option.label}
				</button>
			))}
		</div>
	);
}

export function Switch({
	isOn,
	onChange,
	children,
}: {
	isOn: boolean;
	onChange: (isOn: boolean) => void;
	children: ReactNode;
}) {
	return (
		<button type="button" role="switch" className="switch" aria-checked={isOn} onClick={() => onChange(!isOn)}>
			<i />
			<span>{children}</span>
		</button>
	);
}

export function CopyButton({ text }: { text: string }) {
	const [isCopied, setIsCopied] = useState(false);

	useEffect(() => {
		if (!isCopied) return;
		const timer = setTimeout(() => setIsCopied(false), 1600);
		return () => clearTimeout(timer);
	}, [isCopied]);

	return (
		<button
			type="button"
			className={isCopied ? "copy copied" : "copy"}
			onClick={() => navigator.clipboard.writeText(text).then(() => setIsCopied(true))}
		>
			{isCopied ? "Copied" : "Copy"}
		</button>
	);
}
