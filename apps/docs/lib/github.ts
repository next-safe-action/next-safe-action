export async function fetchGitHubStars(): Promise<number | null> {
	try {
		const res = await fetch("https://api.github.com/repos/next-safe-action/next-safe-action", {
			next: { revalidate: 3600 },
		});

		if (!res.ok) return null;

		const data = (await res.json()) as { stargazers_count: number };
		return data.stargazers_count;
	} catch {
		return null;
	}
}
