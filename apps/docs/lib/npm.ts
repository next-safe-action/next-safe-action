import { unstable_cache } from "next/cache";

/** An error in here makes Next.js keep the last saved number, and try again the next time it renders the page. */
const getMonthlyDownloads = unstable_cache(
	async () => {
		const res = await fetch("https://api.npmjs.org/downloads/point/last-month/next-safe-action");

		if (!res.ok) throw new Error(`npm returned ${res.status}`);

		const data = (await res.json()) as { downloads: number };
		return data.downloads;
	},
	["npm-monthly-downloads"],
	{ revalidate: 86400 }
);

/** Null only when npm does not answer and there is no saved number yet. */
export async function fetchMonthlyDownloads(): Promise<number | null> {
	try {
		return await getMonthlyDownloads();
	} catch (e) {
		console.error("[npm] failed to fetch the downloads:", e);
		return null;
	}
}
