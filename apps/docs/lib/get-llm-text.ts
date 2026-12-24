import type { InferPageType } from "fumadocs-core/source";
import type { source } from "@/lib/source";

export async function getLLMText(page: InferPageType<typeof source>) {
	const processed = await page.data.getText("processed");

	// The exports keep the source of the pages, where these blocks have only the names of the packages.
	const text = processed
		.replace(/^(\s*```)package-install\n(\s*)/gm, "$1bash\n$2npm install ")
		// A diagram is a component, which Markdown readers drop together with its description.
		.replace(/^<\w+Diagram\s+alt="([^"]*)"\s*\/>/gm, "Diagram: $1");

	return `# ${page.data.title} (${page.url})\n\n${text}`;
}
