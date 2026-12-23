import { unstable_cache } from "next/cache";
import type { SponsorsByTier } from "./sponsors";

const HOUR = 3600;

/**
 * Reads a value from a JSON file on the network, and saves it for `revalidate` seconds. An error inside of the cache
 * makes Next.js keep the last saved value, and try again the next time it renders a page. The result is null only when
 * there is no saved value yet.
 */
function savedValue<Data, Value>(url: string, revalidate: number, pick: (data: Data) => Value) {
	const read = unstable_cache(
		async () => {
			const res = await fetch(url);
			if (!res.ok) throw new Error(`${url} returned ${res.status}`);
			return pick((await res.json()) as Data);
		},
		[url],
		{ revalidate }
	);

	return async (): Promise<Value | null> => {
		try {
			return await read();
		} catch (e) {
			console.error(`[remote-data] no value for ${url}:`, e);
			return null;
		}
	};
}

export const fetchGitHubStars = savedValue(
	"https://api.github.com/repos/next-safe-action/next-safe-action",
	HOUR,
	(data: { stargazers_count: number }) => data.stargazers_count
);

export const fetchMonthlyDownloads = savedValue(
	"https://api.npmjs.org/downloads/point/last-month/next-safe-action",
	24 * HOUR,
	(data: { downloads: number }) => data.downloads
);

/** The same generated file that the sponsors section of the README comes from. */
export const fetchSponsors = savedValue(
	"https://raw.githubusercontent.com/TheEdoRan/sponsors-data/main/generated/next-safe-action/sponsors.json",
	HOUR,
	(data: SponsorsByTier) => data
);
