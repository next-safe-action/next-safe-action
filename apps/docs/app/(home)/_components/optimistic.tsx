"use client";

import { createSafeActionClient, returnServerError } from "next-safe-action";
import { useOptimisticAction } from "next-safe-action/hooks";
import Link from "next/link";
import { startTransition, useCallback, useRef, useState } from "react";
import { sleep } from "../_lib/geometry";
import { Code } from "./code";
import { Switch } from "./controls";
import { useLanding } from "./landing-provider";

const CODE = `const { execute, optimisticState } =
  useOptimisticAction(likeProfile, {
    currentState: { likes },
    updateFn: ({ likes }) => ({ likes: likes + 1 }),
  });`;

const actionClient = createSafeActionClient();

export function Optimistic() {
	const { line } = useLanding();
	const [likes, setLikes] = useState(12);
	const [isRefusing, setIsRefusing] = useState(false);
	const [refusedLikes, setRefusedLikes] = useState<number | null>(null);
	const [news, setNews] = useState("Press Like and watch which side moves first");
	const server = useRef({ likes, isRefusing });

	const likeProfile = useCallback(() => {
		const action = actionClient.action(async () => {
			await sleep(1500);
			if (server.current.isRefusing) returnServerError("Likes are closed");
			server.current.likes += 1;
			return { likes: server.current.likes };
		});
		// Next.js keeps the transition of a Server Action open until it has answered, and commits the new page data
		// with it. This action runs in the browser, so both have to happen here.
		return new Promise<Awaited<ReturnType<typeof action>>>((resolve, reject) => {
			startTransition(async () => {
				try {
					const result = await action();
					startTransition(() => setLikes(server.current.likes));
					resolve(result);
				} catch (error) {
					reject(error as Error);
				}
			});
		});
	}, []);

	const { execute, optimisticState, isExecuting } = useOptimisticAction(likeProfile, {
		currentState: { likes },
		updateFn: (current) => ({ likes: current.likes + 1 }),
		onSuccess: () => setNews("The server agreed, so nothing on the screen had to move"),
		onError: ({ error }) => {
			setRefusedLikes(server.current.likes + 1);
			setNews(`The server refused with “${error.serverError}”, and the screen went back`);
			void line.ride("screen", "back", 500);
		},
	});

	const like = () => {
		if (isExecuting) return;
		setRefusedLikes(null);
		setNews("The screen already changed, the server is still working");
		void line.ride("screen", "in", 240);
		void line.ride("server", "in", 1450);
		execute();
	};

	return (
		<section className="ahead" data-line="ahead">
			<div className="wrap">
				<div className="pair">
					<div>
						<h2>Built in optimistic updates</h2>
						<p className="body-text">
							<code>useOptimisticAction</code> shows the new state as soon as someone clicks, while the call is still on
							the way. If the server refuses, the screen returns to the last real value, and you don't have to worry
							about it.
						</p>
						<Link className="doc-link" href="/docs/guides/optimistic-updates">
							Read about optimistic updates
						</Link>
					</div>
					<pre className="wrapping">
						<Code>{CODE}</Code>
					</pre>
				</div>
				<div>
					<div className="fork" data-line="fork">
						<div className="side" data-line="screen">
							<p>On the screen</p>
							<div className="side-value">
								{refusedLikes !== null && <s>{refusedLikes}</s>}
								{optimisticState.likes} likes
							</div>
							<div className="side-foot">
								<button type="button" className="btn small" aria-disabled={isExecuting || undefined} onClick={like}>
									Like
								</button>
							</div>
						</div>
						<div className="side" data-line="server">
							<p>On the server</p>
							<div className="side-value">{likes} likes</div>
							<div className="side-foot">
								<Switch
									isOn={isRefusing}
									onChange={(next) => {
										server.current.isRefusing = next;
										setIsRefusing(next);
									}}
								>
									Refuse it
								</Switch>
							</div>
						</div>
					</div>
					<p className="news" data-line="news" aria-live="polite">
						{news}
					</p>
				</div>
			</div>
		</section>
	);
}
