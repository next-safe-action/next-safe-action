import type { CSSProperties } from "react";
import type { Sponsor, SponsorsByTier } from "@/lib/sponsors";
import { formatNumber } from "../_lib/print";
import { BecomeSponsor } from "./become-sponsor";

const MAX_TAGLINE = 40;

/** Highest tier first. A tier without sponsors is not shown. */
const TIERS: { names: [one: string, many: string]; groups: (keyof SponsorsByTier)[]; size: number }[] = [
	{ names: ["Premier sponsor", "Premier sponsors"], groups: ["premier"], size: 112 },
	{ names: ["Special sponsor", "Special sponsors"], groups: ["special"], size: 104 },
	{ names: ["Partner", "Partners"], groups: ["partner"], size: 96 },
	{ names: ["Sponsor", "Sponsors"], groups: ["sponsor"], size: 92 },
	{ names: ["Backer", "Backers"], groups: ["backer"], size: 88 },
	{ names: ["Supporter", "Supporters"], groups: ["supporter"], size: 96 },
	{ names: ["Past sponsor", "Past sponsors"], groups: ["notable", "past"], size: 56 },
];

function SponsorLink({ sponsor, size }: { sponsor: Sponsor; size: number }) {
	const { name, url, image, logo, logoDark, tagline, showName } = sponsor;
	if (logo) {
		return (
			<a className="sponsor named logo" href={url}>
				<img className={logoDark ? "dark:hidden" : undefined} src={logo} alt={name} loading="lazy" />
				{logoDark && <img className="hidden dark:block" src={logoDark} alt={name} loading="lazy" />}
				{tagline && <small>{tagline.slice(0, MAX_TAGLINE)}</small>}
			</a>
		);
	}
	if (showName) {
		return (
			<a className="sponsor named" href={url} style={{ "--sz": "44px" } as CSSProperties}>
				<img src={image} alt="" width={44} height={44} loading="lazy" />
				{name}
			</a>
		);
	}
	return (
		<a
			className="sponsor"
			data-line="bead"
			href={url}
			aria-label={name}
			style={{ "--sz": `${size}px` } as CSSProperties}
		>
			<img src={image} alt="" width={size} height={size} loading="lazy" />
			<span className="tooltip" aria-hidden="true">
				{name}
			</span>
		</a>
	);
}

export function Sponsors({
	sponsors,
	monthlyDownloads,
}: {
	sponsors: SponsorsByTier | null;
	monthlyDownloads: number | null;
}) {
	return (
		<section className="sponsors" id="sponsors" data-line="sponsors">
			<div className="wrap">
				<div className="head" data-line="stop">
					<h2>And some of them help pay for it</h2>
					<p className="body-text">
						next-safe-action has been free since the first release in April 2023,{" "}
						{monthlyDownloads !== null &&
							`it was downloaded about ${formatNumber(Math.round(monthlyDownloads / 10_000) * 10_000)} times in the last month, `}
						and one person still writes nearly all of it. These people and companies have paid for part of that time.
					</p>
				</div>
				{sponsors &&
					TIERS.map(({ names, groups, size }) => {
						const rows = groups.map((group) => sponsors[group] ?? []).filter((row) => row.length > 0);
						const count = rows.flat().length;
						if (count === 0) return null;
						return (
							<div key={names[0]} className="tier">
								<div className="tier-name">
									<h3 data-line="stop">{names[count === 1 ? 0 : 1]}</h3>
								</div>
								{rows.map((row) => (
									<div key={row[0]!.login} className="sponsor-row" data-line="stop">
										{row.map((sponsor) => (
											<SponsorLink key={sponsor.login} sponsor={sponsor} size={size} />
										))}
									</div>
								))}
							</div>
						);
					})}
				<BecomeSponsor />
				<p className="fine" data-line="sponsor-terms">
					From $5 a month, or once if you prefer, and companies from $100 a month get their logo and a link here and in
					the README
				</p>
			</div>
		</section>
	);
}
