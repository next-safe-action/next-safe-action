import { DocsLayout } from "fumadocs-ui/layouts/docs";
import { resolveLinkItems } from "fumadocs-ui/layouts/shared";
import type { ReactNode } from "react";
import { DocsSponsors } from "@/components/docs-sponsors";
import { addSidebarBadge } from "@/lib/page-tree-utils";
import { fetchSponsors } from "@/lib/remote-data";
import { baseLayoutOptions } from "@/lib/shared-layout";
import { source } from "@/lib/source";
import { version } from "../../../../packages/next-safe-action/package.json";

// Fumadocs puts the GitHub link after all the others, so it is resolved here to have the version after it.
const links = [
	...resolveLinkItems({ githubUrl: baseLayoutOptions.githubUrl }),
	{
		type: "icon" as const,
		url: `${baseLayoutOptions.githubUrl}/releases/tag/next-safe-action@${version}`,
		text: `v${version}`,
		label: `Version ${version}, release notes`,
		icon: <span className="text-xs tabular-nums">v{version}</span>,
		external: true,
	},
];

export default async function Layout({ children }: { children: ReactNode }) {
	const sponsors = await fetchSponsors();
	const tree = addSidebarBadge(source.getPageTree(), "/docs/integrations/neon", "NEW");

	return (
		<DocsLayout
			tree={tree}
			nav={baseLayoutOptions.nav}
			slots={baseLayoutOptions.slots}
			links={links}
			// The table of contents, which has the sponsors, is hidden below the xl breakpoint.
			sidebar={{ footer: <DocsSponsors sponsors={sponsors} className="mt-3 xl:hidden" /> }}
		>
			{children}
		</DocsLayout>
	);
}
