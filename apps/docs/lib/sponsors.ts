export type Sponsor = {
	login: string;
	name: string;
	url: string;
	image: string;
	/** The name is written next to the avatar, instead of in a tooltip. */
	showName?: boolean;
	logo?: string;
	logoDark?: string;
	tagline?: string;
	/** The GitHub bio, or a longer text that the sponsor asked for. */
	description?: string;
	website?: string;
	/** When the monthly sponsorship started, as an ISO date. */
	since?: string;
};

export type SponsorTier = "premier" | "special" | "partner" | "sponsor" | "backer" | "supporter" | "notable" | "past";

export type SponsorsByTier = Partial<Record<SponsorTier, Sponsor[]>>;

export const SPONSOR_URL = "https://github.com/sponsors/TheEdoRan";

/** The tiers that have a place in the sidebar of the docs, with the monthly price in dollars from GitHub Sponsors. */
export const SIDEBAR_TIERS = {
	premier: {
		name: "Premier sponsor",
		price: 1000,
		perk: "A larger logo in its own row, above every other sponsor, here, on the home page and in the README, and a private chat channel with the maintainer.",
	},
	special: {
		name: "Special sponsor",
		price: 500,
		perk: "Your logo here on every docs page, above the partners on the home page and in the README, and on the social images of the site.",
	},
	partner: {
		name: "Partner",
		price: 250,
		perk: "Your logo here on every docs page, and with a link and a tagline on the home page and in the README.",
	},
};

export type SidebarTier = keyof typeof SIDEBAR_TIERS;
