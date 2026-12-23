export async function fetchMonthlyDownloads(): Promise<number | null> {
	try {
		const res = await fetch("https://api.npmjs.org/downloads/point/last-month/next-safe-action", {
			next: { revalidate: 86400 },
		});

		if (!res.ok) return null;

		const data = (await res.json()) as { downloads: number };
		return data.downloads;
	} catch {
		return null;
	}
}
