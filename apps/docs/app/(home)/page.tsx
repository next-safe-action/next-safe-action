import { getLLMText } from "@/lib/get-llm-text";
import { getLLMsIndex } from "@/lib/llms-index";
import { fetchGitHubStars, fetchMonthlyDownloads, fetchSponsors } from "@/lib/remote-data";
import { source } from "@/lib/source";
import { Agents } from "./_components/agents";
import { Ending } from "./_components/ending";
import { Footer } from "./_components/footer";
import { Hero } from "./_components/hero";
import { Inspector } from "./_components/inspector";
import { Integrations } from "./_components/integrations";
import { LandingProvider } from "./_components/landing-provider";
import { Optimistic } from "./_components/optimistic";
import { PageLine } from "./_components/page-line";
import { Queue } from "./_components/queue";
import { Sponsors } from "./_components/sponsors";
import { Testimonials } from "./_components/testimonials";
import { WriteAction } from "./_components/write-action";
import { OPENING_CALL_ID, OPENING_PROFILE, runAction } from "./_lib/run-action";
import "./landing.css";

const PREVIEW_LENGTH = 900;

/** The first lines of the files that agents read, the same text those routes answer with. */
async function getDocPreviews() {
	const middleware = source.getPage(["guides", "middleware"]);
	const [first] = source.getPages();
	const page = middleware && (await getLLMText(middleware));
	const full = first && (await getLLMText(first));
	const cut = (text = "") => text.slice(0, PREVIEW_LENGTH).replace(/\n{3,}/g, "\n\n");
	return { page: cut(page), index: cut(getLLMsIndex()), full: cut(full) };
}

export default async function HomePage() {
	const [stars, sponsors, monthlyDownloads, previews, call] = await Promise.all([
		fetchGitHubStars(),
		fetchSponsors(),
		fetchMonthlyDownloads(),
		getDocPreviews(),
		runAction(OPENING_PROFILE),
	]);
	const openingCall = { ...call, id: OPENING_CALL_ID };

	return (
		<LandingProvider openingCall={openingCall}>
			<div className="landing">
				<PageLine>
					<Hero openingCall={openingCall} />
					<section className="before" data-line="before">
						<div className="wrap" data-line="column">
							<h2>The action you just called, broken down</h2>
							<p className="body-text">
								We start from a plain Server Action with no checks, then add validation, middleware and a React hook,
								one step at a time. Each step has a small demo that shows what comes back.
							</p>
						</div>
					</section>
					<WriteAction />
					<Inspector />
					<Optimistic />
					<Queue />
					<Integrations />
					<Agents previews={previews} />
					<Testimonials />
					<Sponsors sponsors={sponsors} monthlyDownloads={monthlyDownloads} />
					<Ending stars={stars} />
				</PageLine>
				<Footer />
			</div>
		</LandingProvider>
	);
}
