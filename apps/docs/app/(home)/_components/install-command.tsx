"use client";

import { CopyButton, RadioGroup } from "./controls";
import { useLanding, type PackageManager } from "./landing-provider";

const COMMANDS: Record<PackageManager, string> = {
	npm: "npm i",
	pnpm: "pnpm add",
	yarn: "yarn add",
	bun: "bun add",
};
const OPTIONS = (Object.keys(COMMANDS) as PackageManager[]).map((value) => ({ value, label: value }));

export function InstallCommand({ packages = ["next-safe-action", "zod"] }: { packages?: string[] }) {
	const { packageManager, setPackageManager } = useLanding();
	const words = [...COMMANDS[packageManager].split(" "), ...packages];

	return (
		<div className="install">
			<RadioGroup
				className="package-managers"
				label="Package manager"
				options={OPTIONS}
				value={packageManager}
				onChange={setPackageManager}
			/>
			{/* A package name never breaks in the middle as long as it fits. */}
			<code>{words.flatMap((word) => [<span key={word}>{word}</span>, " "])}</code>
			<CopyButton text={words.join(" ")} />
		</div>
	);
}
