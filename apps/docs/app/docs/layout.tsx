import { DocsLayout } from "fumadocs-ui/layouts/docs";
import type { ReactNode } from "react";
import { DocsSponsors } from "@/components/docs-sponsors";
import { addSidebarBadge } from "@/lib/page-tree-utils";
import { fetchSponsors } from "@/lib/remote-data";
import { baseLayoutOptions } from "@/lib/shared-layout";
import { source } from "@/lib/source";

export default async function Layout({ children }: { children: ReactNode }) {
	const sponsors = await fetchSponsors();
	let tree = addSidebarBadge(source.getPageTree(), "/docs/ai-skills", "NEW");
	tree = addSidebarBadge(tree, "/docs/integrations/tanstack-query", "NEW");
	tree = addSidebarBadge(tree, "/docs/integrations/better-auth", "NEW");
	tree = addSidebarBadge(tree, "/docs/integrations/neon", "NEW");

	return (
		<DocsLayout
			tree={tree}
			{...baseLayoutOptions}
			// The table of contents, which has the sponsors, is hidden below the xl breakpoint.
			sidebar={{ footer: <DocsSponsors sponsors={sponsors} className="mt-3 xl:hidden" /> }}
		>
			{children}
		</DocsLayout>
	);
}
