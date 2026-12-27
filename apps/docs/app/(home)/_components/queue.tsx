"use client";

import { createSafeActionClient, returnServerError } from "next-safe-action";
import { useOptimisticStateAction } from "next-safe-action/hooks";
import Link from "next/link";
import { useCallback, useRef, useState } from "react";
import { sleep } from "../_lib/geometry";
import { loadZod } from "../_lib/run-action";
import { Code, highlight } from "./code";
import { Switch } from "./controls";

const CODE = `export const addToCart = actionClient
  .inputSchema(z.object({ quantity: z.number().int() }))
  .stateAction(async ({ parsedInput }, { prevResult }) => {
    const before = prevResult.data?.items ?? 0;
    return { items: before + parsedInput.quantity };
  });`;

const MAX_WAITING = 8;
const TOKEN_SIZE = 40;
const TOKEN_GAP = 48;

type Cart = { items: number };
type QueuedCall = { id: number; quantity: number; isRefused: boolean };

const actionClient = createSafeActionClient();

export function Queue() {
	/** The calls that have not been answered, and the first one is running once `runningId` says so. */
	const [queue, setQueue] = useState<QueuedCall[]>([]);
	const [runningId, setRunningId] = useState<number | null>(null);
	const [saved, setSaved] = useState<Cart>({ items: 0 });
	const [willRefuse, setWillRefuse] = useState(false);
	const [news, setNews] = useState("Press the add buttons a few times in a row");
	const [trackWidth, setTrackWidth] = useState(0);
	const pending = useRef<QueuedCall[]>([]);
	const lastId = useRef(0);

	const [addToCart] = useState(() =>
		actionClient
			.inputSchema(async () => {
				const z = await loadZod();
				return z.object({ quantity: z.number().int() });
			})
			.stateAction<Cart>(async ({ parsedInput }, { prevResult }) => {
				// The hook runs one call at a time, in the order of the clicks.
				const call = pending.current[0];
				setRunningId(call?.id ?? null);
				await sleep(1300);
				if (call?.isRefused) returnServerError("Out of stock");
				const before = prevResult.data?.items ?? 0;
				return { items: before + parsedInput.quantity };
			})
	);

	const { execute, optimisticState } = useOptimisticStateAction(addToCart, {
		// Without it, a queue that ends with a refused call would also take the calls saved before it off the screen.
		currentState: saved,
		updateFn: (cart, input) => ({ items: cart.items + input.quantity }),
		onSuccess: ({ data, input }) => {
			setSaved(data);
			setNews(`Added ${input.quantity}, so the cart holds ${data.items} now`);
		},
		onError: ({ error, input }) =>
			setNews(`The server refused to add ${input.quantity} (“${error.serverError}”), and the next calls still run`),
		onSettled: () => {
			pending.current = pending.current.slice(1);
			setQueue(pending.current);
			setRunningId(null);
		},
	});

	const add = (quantity: number) => {
		if (pending.current.length > MAX_WAITING) {
			setNews("Eight are waiting already, let the server catch up");
			return;
		}
		pending.current = [...pending.current, { id: ++lastId.current, quantity, isRefused: willRefuse }];
		setQueue(pending.current);
		setWillRefuse(false);
		execute({ quantity });
	};

	const measureTrack = useCallback((track: HTMLDivElement | null) => {
		if (!track) return;
		const observer = new ResizeObserver(() => setTrackWidth(track.clientWidth));
		observer.observe(track);
		return () => observer.disconnect();
	}, []);

	const running = queue.find((call) => call.id === runningId);
	const waiting = queue.filter((call) => call.id !== runningId);
	const trackEnd = trackWidth - TOKEN_SIZE - 18;
	const gap = Math.min(TOKEN_GAP, trackEnd / Math.max(1, waiting.length));

	return (
		<section className="queue">
			<div className="wrap">
				<div className="pair">
					<div>
						<h2>Overlapping calls run in order</h2>
						<p className="body-text">
							With <code>useOptimisticStateAction</code>, calls run one at a time, in the order you made them. Each one
							gets the result of the previous call in <code>prevResult</code>, so no update is lost when someone clicks
							faster than the server can answer.
						</p>
						<Link className="doc-link" href="/docs/guides/coordinating-mutations">
							Read about coordinating mutations
						</Link>
					</div>
					<pre className="wrapping">
						<Code>{CODE}</Code>
					</pre>
				</div>
				<div className="belt">
					<div className="adds" role="group" aria-label="Add items to the cart">
						{[1, 2, 5].map((quantity) => (
							<button key={quantity} type="button" className="btn small" onClick={() => add(quantity)}>
								Add {quantity}
							</button>
						))}
					</div>
					<div className="track" data-line="queue" ref={measureTrack}>
						{queue.map((call) => {
							const place = waiting.indexOf(call);
							const x = place < 0 ? trackWidth : Math.max(0, trackEnd - place * gap);
							return (
								<span
									key={call.id}
									className={call.isRefused ? "queued refused" : "queued"}
									style={{ left: x, opacity: place < 0 ? 0 : 1 }}
								>
									+{call.quantity}
								</span>
							);
						})}
					</div>
					<div className="gate" data-line="gate">
						<p>{running ? "Running now" : "Nothing is running"}</p>
						<pre>
							{highlight(`prevResult.data: { items: ${saved.items} }`)}
							{running && highlight(`\nparsedInput: { quantity: ${running.quantity} }`)}
						</pre>
						<div className="progress">{running && <i key={running.id} />}</div>
					</div>
					<div className="totals">
						<div>
							On the screen<b>{optimisticState.items}</b>
						</div>
						<div>
							Saved<b>{saved.items}</b>
						</div>
					</div>
				</div>
				<div className="belt-foot">
					<Switch isOn={willRefuse} onChange={setWillRefuse}>
						Refuse the next one
					</Switch>
					<span aria-live="polite">{news}</span>
				</div>
			</div>
		</section>
	);
}
