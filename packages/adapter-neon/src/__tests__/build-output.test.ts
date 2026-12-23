import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, expect, test } from "vitest";

const packageRoot = path.resolve(fileURLToPath(import.meta.url), "../../..");
const outDir = mkdtempSync(path.join(tmpdir(), "adapter-neon-build-"));

// Follows the relative imports, because the entry points share a chunk.
function readEntry(file: string): string {
	const code = readFileSync(path.join(outDir, file), "utf8");
	const chunks = [...code.matchAll(/from "\.\/([^"]+)"/g)].map(([, chunk]) => readEntry(chunk!));
	return [code, ...chunks].join("\n");
}

beforeAll(() => {
	execFileSync(path.join(packageRoot, "node_modules/.bin/tsdown"), ["--out-dir", outDir, "--no-dts"], {
		cwd: packageRoot,
		stdio: "ignore",
	});
}, 120_000);

afterAll(() => {
	rmSync(outDir, { recursive: true, force: true });
});

// A `.js` extension bypasses the bundler aliases of Next.js and breaks `next build`.
// See https://github.com/next-safe-action/next-safe-action/issues/476.
test.each(["index.mjs", "data-api.mjs"])("%s keeps `next/*` imports extensionless", (file) => {
	const bundle = readEntry(file);

	expect(bundle).toContain('from "next/navigation"');
	expect(bundle).not.toMatch(/from "next\/[^"]+\.js"/);
});

test("the main entry does not need the optional `@neon/postgrest-js` peer", () => {
	expect(readEntry("index.mjs")).not.toContain("@neon/postgrest-js");
	expect(readEntry("data-api.mjs")).toContain('from "@neon/postgrest-js"');
});
