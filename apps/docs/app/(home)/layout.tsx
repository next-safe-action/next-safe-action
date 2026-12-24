import { HomeLayout } from "fumadocs-ui/layouts/home";
import type { LinkItemType } from "fumadocs-ui/layouts/shared";
import type { ReactNode } from "react";
import { fetchGitHubStars } from "@/lib/remote-data";
import { baseLayoutOptions } from "@/lib/shared-layout";
import { NavStar } from "./_components/nav-star";

const links: LinkItemType[] = [
	{ text: "Docs", url: "/docs/introduction" },
	{ text: "Integrations", url: "/#integrations" },
	{ text: "For agents", url: "/#agents" },
	{ text: "Sponsors", url: "/#sponsors" },
	{
		text: "Changelog",
		url: "https://github.com/next-safe-action/next-safe-action/releases",
		external: true,
	},
];

export default async function Layout({ children }: { children: ReactNode }) {
	const stars = await fetchGitHubStars();

	return (
		<HomeLayout
			className="landing-layout"
			links={links}
			slots={baseLayoutOptions.slots}
			nav={{ ...baseLayoutOptions.nav, transparentMode: "top", children: <NavStar stars={stars} /> }}
		>
			{children}
		</HomeLayout>
	);
}
