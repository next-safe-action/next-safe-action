import Link from "next/link";
import { SPONSOR_URL } from "@/lib/sponsors";

const REPOSITORY = "https://github.com/next-safe-action/next-safe-action";

export function Footer() {
	return (
		<footer>
			<div className="wrap">
				<span>next-safe-action is MIT licensed</span>
				<Link href="/docs/introduction">Docs</Link>
				<a href={`${REPOSITORY}/discussions`}>Discussions</a>
				<a href={`${REPOSITORY}/releases`}>Changelog</a>
				<a href="https://www.npmjs.com/package/next-safe-action">npm</a>
				<a href={SPONSOR_URL}>Sponsor the work</a>
			</div>
		</footer>
	);
}
