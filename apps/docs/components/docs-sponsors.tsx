"use client";

import { Heart, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { EmptyPlace, SponsorPlace } from "@/components/sponsor-card";
import { SPONSOR_URL, type SponsorsByTier } from "@/lib/sponsors";

/** How long each special sponsor stays in view before the next one. */
const TURN_MS = 6000;
/** The row of partners never looks shorter than this: empty places fill it up. */
const PARTNER_PLACES = 3;

const PLACE = "grid grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] place-items-center";
const FILLED = "border bg-fd-card transition-colors hover:border-fd-foreground/40";
const EMPTY =
	"border-[1.5px] border-dashed border-fd-foreground/20 text-fd-foreground/35 transition-colors hover:border-fd-foreground/60 hover:text-fd-foreground";

/**
 * The sponsors on each docs page: under the table of contents on wide screens, and at the bottom of the sidebar on the
 * others. Premier sponsors always show. Special sponsors share one place and take turns in it. Without sponsors, the
 * places stay empty and say what they cost, and the large one offers the premier tier too. On short screens the places
 * are smaller, to leave room for the links of the sidebar.
 */
export function DocsSponsors({ sponsors, className }: { sponsors: SponsorsByTier | null; className: string }) {
	const { premier = [], special = [], partner = [] } = sponsors ?? {};
	const [current, setCurrent] = useState(0);
	const [isPaused, setIsPaused] = useState(false);

	useEffect(() => {
		if (special.length < 2 || isPaused) return;
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		const timer = setInterval(() => setCurrent((index) => (index + 1) % special.length), TURN_MS);
		return () => clearInterval(timer);
	}, [isPaused, special.length]);

	// The list can get shorter when the data is read again, so the index wraps.
	const shown = special[current % Math.max(special.length, 1)];

	return (
		<div
			className={`text-sm ${className}`}
			onMouseEnter={() => setIsPaused(true)}
			onMouseLeave={() => setIsPaused(false)}
			onFocus={() => setIsPaused(true)}
			onBlur={() => setIsPaused(false)}
		>
			<a
				href={SPONSOR_URL}
				className="text-fd-muted-foreground hover:text-fd-foreground flex w-fit items-center gap-1.5 transition-colors"
			>
				<Heart className="size-3.5 fill-current text-[#d6409f]" aria-hidden="true" />
				Sponsors
			</a>
			{premier.map((sponsor) => (
				<SponsorPlace
					key={sponsor.login}
					sponsor={sponsor}
					tier="premier"
					className={`short:mt-2 short:h-10 short:rounded-xl mt-3 h-26 rounded-2xl ${PLACE} ${FILLED}`}
				/>
			))}
			{shown ? (
				<SponsorPlace
					key={shown.login}
					sponsor={shown}
					tier="special"
					className={`short:mt-2 short:h-10 short:rounded-xl mt-3 h-20 rounded-2xl ${PLACE} ${FILLED}`}
				/>
			) : (
				<EmptyPlace
					tiers={premier.length > 0 ? ["special"] : ["premier", "special"]}
					className={`short:mt-2 short:h-10 short:rounded-xl mt-3 h-20 rounded-2xl ${PLACE} ${EMPTY}`}
				>
					<Plus className="size-4 stroke-[1.5]" aria-hidden="true" />
				</EmptyPlace>
			)}
			{special.length > 1 && (
				<div className="mt-1 flex justify-center">
					{special.map((sponsor, index) => (
						<button
							key={sponsor.login}
							type="button"
							aria-label={`Show ${sponsor.name}`}
							aria-current={index === current}
							onClick={() => setCurrent(index)}
							className="group px-1 py-2"
						>
							<span className="bg-fd-foreground/20 group-aria-[current=true]:bg-fd-foreground/60 block h-1.5 w-1.5 rounded-full transition-[width,background-color] group-aria-[current=true]:w-4" />
						</button>
					))}
				</div>
			)}
			<div className="mt-2 grid grid-cols-3 gap-2">
				{partner.map((sponsor) => (
					<SponsorPlace
						key={sponsor.login}
						sponsor={sponsor}
						tier="partner"
						className={`short:h-7 h-9 rounded-full ${PLACE} ${FILLED}`}
					/>
				))}
				{Array.from({ length: Math.max(0, PARTNER_PLACES - partner.length) }, (_, index) => (
					<EmptyPlace key={index} tiers={["partner"]} className={`short:h-7 h-9 rounded-full ${PLACE} ${EMPTY}`}>
						<Plus className="size-3.5 stroke-[1.5]" aria-hidden="true" />
					</EmptyPlace>
				))}
			</div>
		</div>
	);
}
