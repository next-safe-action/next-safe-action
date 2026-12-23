import type { InferPageType } from "fumadocs-core/source";
import type { source } from "@/lib/source";

export async function getLLMText(page: InferPageType<typeof source>) {
	const processed = await page.data.getText("processed");

	// The exports keep the source of the pages, where these blocks have only the names of the packages.
	const text = processed.replace(/^(\s*```)package-install\n(\s*)/gm, "$1bash\n$2npm install ");

	return `# ${page.data.title} (${page.url})\n\n${text}`;
}
