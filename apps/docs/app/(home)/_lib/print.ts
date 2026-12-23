import type { Profile } from "./run-action";

/** Prints a value the way it would be written in code, without the quotes around the keys. */
export function printValue(value: unknown, indent = ""): string {
	if (value === undefined) return "undefined";
	if (Array.isArray(value)) return `[${value.map((item) => printValue(item, indent)).join(", ")}]`;
	if (value !== null && typeof value === "object") {
		const entries = Object.entries(value);
		if (entries.length === 0) return "{}";
		const lines = entries.map(([key, item]) => `${indent}  ${key}: ${printValue(item, `${indent}  `)}`);
		return `{\n${lines.join(",\n")}\n${indent}}`;
	}
	return JSON.stringify(value);
}

export const formatNumber = (value: number) => value.toLocaleString("en-US");

/** A name that is too short for the schema. */
export const firstLetter = (name: string) => Array.from(name)[0] ?? "";

export const quoteName = (name: string) => (name.trim() ? `“${name}”` : "an empty name");

/** The same profile, with nothing left in it that the schema accepts. */
export const breakProfile = ({ name, email }: Profile): Profile => ({
	name: firstLetter(name),
	email: `${email.split("@")[0]}@`,
});
