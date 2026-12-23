"use client";

import Link from "next/link";
import { starPath } from "../_lib/geometry";
import { formatNumber } from "../_lib/print";
import { isRunning, ranServerCode } from "../_lib/run-action";
import { Glyph } from "./glyph";
import { InstallCommand } from "./install-command";
import { useLanding } from "./landing-provider";

const REPOSITORY = "https://github.com/next-safe-action/next-safe-action";
// The outline begins at the left tip, because that is where the line arrives.
const STAR = starPath(140, 144, 138, 8);

function summarize(sent: number, stopped: number) {
	if (sent === 0) {
		return "“Ada” went through the middleware, the schema and the server code of a real action while you read, and came back as typed data. The same few lines do this in your project.";
	}
	const calls = sent === 1 ? "a call" : `${sent} calls`;
	const subject =
		stopped === sent
			? sent === 1
				? "it was"
				: "all of them were"
			: stopped === 1
				? "one of them was"
				: `${stopped} of them were`;
	const ending = stopped > 0 ? `, and ${subject} stopped before your code ran` : "";
	return `You sent ${calls} through a real action on this page${ending}. The same few lines do this in your project.`;
}

export function Ending({ stars }: { stars: number | null }) {
	const { calls, openingCallId } = useLanding();
	const finished = calls.filter((call) => !isRunning(call));
	const sent = finished.filter((call) => call.id !== openingCallId);
	const stopped = sent.filter((call) => !ranServerCode(call));
	const log = sent.length > 0 ? sent.slice(-4) : finished.slice(0, 1);

	return (
		<section className="ending" data-line="ending">
			<div className="wrap">
				<div>
					<h2>Now send one from your own app</h2>
					<p className="body-text">{summarize(sent.length, stopped.length)}</p>
					<ul className="log" aria-label="Calls you sent">
						{log.map((call) => (
							<li key={call.id}>
								<Glyph shape={call.kind ?? "pending"} />
								<code>{`{ name: ${JSON.stringify(call.config.name)}, email: ${JSON.stringify(call.config.email)} }`}</code>
								<code>{call.kind === "navigation" ? "hasNavigated" : call.kind}</code>
							</li>
						))}
					</ul>
					<InstallCommand />
					<div className="actions">
						<Link className="btn" href="/docs/quick-start">
							Read the quick start
						</Link>
						<a className="btn hollow" href={REPOSITORY}>
							Browse the source
						</a>
					</div>
				</div>
				<a className="big-star" href={REPOSITORY}>
					<div className="shape">
						<svg viewBox="0 0 280 272" strokeWidth="2" strokeLinejoin="round" aria-hidden="true" data-line="star-shape">
							<path className="outline-rest" d={STAR} vectorEffect="non-scaling-stroke" />
							<path className="outline-drawn" d={STAR} pathLength={1} data-line="big-star" />
						</svg>
						{stars !== null && (
							<div className="star-count">
								<span className="count-now">{formatNumber(stars)}</span>
								<span className="count-next" aria-hidden="true">
									{formatNumber(stars + 1)}
								</span>
							</div>
						)}
					</div>
					<u>Leave a star on GitHub</u>
				</a>
			</div>
		</section>
	);
}
