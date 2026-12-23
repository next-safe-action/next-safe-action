import { DocsPage, DocsBody, DocsTitle } from "fumadocs-ui/layouts/docs/page";
import { notFound } from "next/navigation";
import { MarkdownCopyButton, ViewOptions } from "@/components/ai/page-actions";
import { DocsSponsors } from "@/components/docs-sponsors";
import { OG_SIZE } from "@/lib/og-size";
import { fetchSponsors } from "@/lib/remote-data";
import { getPageImage, source } from "@/lib/source";
import { useMDXComponents } from "@/mdx-components";

export default async function Page(props: { params: Promise<{ slug: string[] }> }) {
	const params = await props.params;
	const page = source.getPage(params.slug);
	if (!page) notFound();

	const [sponsors, { body: MDXContent, toc }] = await Promise.all([fetchSponsors(), page.data.load()]);
	const markdownUrl = `${page.url}.md`;
	const githubUrl = `https://github.com/next-safe-action/next-safe-action/blob/main/apps/docs/content/docs/${page.path}`;

	return (
		<DocsPage
			toc={toc}
			// The sponsors stay at the bottom of the window, level with the footer of the sidebar. A long list scrolls above them.
			tableOfContent={{
				container: { className: "pb-4" },
				footer: <DocsSponsors sponsors={sponsors} className="mt-auto shrink-0 pt-8" />,
			}}
			breadcrumb={{ enabled: true, includeSeparator: true }}
			footer={{ enabled: true }}
		>
			<div className="flex flex-row flex-wrap items-center justify-between gap-x-4 gap-y-2">
				<DocsTitle>{page.data.title}</DocsTitle>
				<div className="flex shrink-0 flex-row items-center gap-2">
					<MarkdownCopyButton markdownUrl={markdownUrl} />
					<ViewOptions markdownUrl={markdownUrl} githubUrl={githubUrl} />
				</div>
			</div>
			<DocsBody>
				<MDXContent components={useMDXComponents({})} />
			</DocsBody>
		</DocsPage>
	);
}

export function generateStaticParams() {
	return source.generateParams();
}

export async function generateMetadata(props: { params: Promise<{ slug: string[] }> }) {
	const params = await props.params;
	const page = source.getPage(params.slug);
	if (!page) notFound();

	return {
		title: page.data.title,
		description: page.data.description,
		openGraph: {
			images: { url: getPageImage(page).url, ...OG_SIZE, alt: page.data.title },
		},
	};
}
