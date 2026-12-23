"use client";

import * as HoverCard from "@radix-ui/react-hover-card";
import { ArrowRight, Globe } from "lucide-react";
import type { ReactNode } from "react";
import { SIDEBAR_TIERS, SPONSOR_URL, type SidebarTier, type Sponsor } from "@/lib/sponsors";

const sinceFormat = new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" });

/** The website without the protocol, "www." or the last slash. */
const hostOf = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

/** A link that shows a card next to it on hover and on focus. */
function Place({
	href,
	rel,
	label,
	className,
	card,
	children,
}: {
	href: string;
	rel?: string;
	label: string;
	className: string;
	card: ReactNode;
	children: ReactNode;
}) {
	return (
		<HoverCard.Root openDelay={250} closeDelay={150}>
			<HoverCard.Trigger href={href} rel={rel} aria-label={label} className={className}>
				{children}
			</HoverCard.Trigger>
			<HoverCard.Portal>
				<HoverCard.Content
					side="left"
					sideOffset={8}
					collisionPadding={12}
					className="bg-fd-popover text-fd-popover-foreground data-[state=closed]:animate-fd-popover-out data-[state=open]:animate-fd-popover-in z-50 flex w-68 origin-(--radix-hover-card-content-transform-origin) flex-col gap-3 rounded-xl border p-4 text-sm shadow-lg"
				>
					{card}
				</HoverCard.Content>
			</HoverCard.Portal>
		</HoverCard.Root>
	);
}

/** The logo for the current theme, or the avatar, with the name next to it where there is room. */
function SponsorImage({ sponsor, hasRoom }: { sponsor: Sponsor; hasRoom: boolean }) {
	const { name, image, logo, logoDark, showName } = sponsor;
	if (!logo) {
		return (
			<span className="flex max-w-[85%] items-center gap-2.5 font-medium">
				<img src={image} alt="" className={hasRoom ? "size-9 rounded-full" : "size-5 rounded-full"} />
				{hasRoom && showName && <span className="truncate text-base">{name}</span>}
			</span>
		);
	}
	const size = "max-h-[50%] max-w-[70%] object-contain";
	return (
		<>
			<img src={logo} alt="" className={logoDark ? `${size} dark:hidden` : size} />
			{logoDark && <img src={logoDark} alt="" className={`${size} hidden dark:block`} />}
		</>
	);
}

/** A place with a sponsor. The card shows who they are, their tier and their website. */
export function SponsorPlace({ sponsor, tier, className }: { sponsor: Sponsor; tier: SidebarTier; className: string }) {
	const { login, name, url, image, since, website } = sponsor;
	const description = sponsor.description ?? sponsor.tagline;
	const tierName = SIDEBAR_TIERS[tier].name;

	return (
		<Place
			href={url}
			rel="sponsored noopener"
			label={name}
			className={className}
			card={
				<>
					<div className="flex items-center gap-3">
						<img src={image} alt="" className="bg-fd-muted size-10 shrink-0 rounded-full object-contain" />
						<div className="min-w-0">
							<p className="truncate font-medium">{name}</p>
							<p className="text-fd-muted-foreground truncate text-xs">
								{since ? `${tierName} since ${sinceFormat.format(new Date(since))}` : tierName}
							</p>
						</div>
					</div>
					{description && <p className="text-fd-muted-foreground line-clamp-3">{description}</p>}
					<div className="text-fd-muted-foreground flex flex-wrap gap-x-4 gap-y-1 text-xs">
						{website && (
							<a
								href={website}
								rel="sponsored noopener"
								className="hover:text-fd-foreground inline-flex min-w-0 items-center gap-1.5 transition-colors"
							>
								<Globe className="size-3.5 shrink-0" aria-hidden="true" />
								<span className="truncate">{hostOf(website)}</span>
							</a>
						)}
						<a href={`https://github.com/${login}`} className="hover:text-fd-foreground transition-colors">
							@{login}
						</a>
					</div>
				</>
			}
		>
			<SponsorImage sponsor={sponsor} hasRoom={tier !== "partner"} />
		</Place>
	);
}

/** An empty place. The card shows what the tiers that fit it cost and give. */
export function EmptyPlace({
	tiers,
	className,
	children,
}: {
	tiers: SidebarTier[];
	className: string;
	children: ReactNode;
}) {
	return (
		<Place
			href={SPONSOR_URL}
			label={`Become a ${tiers.map((tier) => SIDEBAR_TIERS[tier].name.toLowerCase()).join(" or a ")}`}
			className={className}
			card={
				<>
					{tiers.map((tier) => {
						const { name, price, perk } = SIDEBAR_TIERS[tier];
						return (
							<div key={tier} className="flex flex-col gap-1">
								<p className="flex items-baseline justify-between gap-3">
									<span className="font-medium">{name}</span>
									<span className="text-fd-muted-foreground text-xs tabular-nums">
										${price.toLocaleString("en")} a month
									</span>
								</p>
								<p className="text-fd-muted-foreground text-[0.8125rem]">{perk}</p>
							</div>
						);
					})}
					<a
						href={SPONSOR_URL}
						className="decoration-fd-foreground/25 hover:decoration-fd-foreground inline-flex w-fit items-center gap-1.5 text-[0.8125rem] font-medium underline underline-offset-4 transition-colors"
					>
						Claim this spot
						<ArrowRight className="size-3.5" aria-hidden="true" />
					</a>
				</>
			}
		>
			{children}
		</Place>
	);
}
