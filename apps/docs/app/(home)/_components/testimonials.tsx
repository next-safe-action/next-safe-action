"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { clamp } from "../_lib/geometry";
import { prefersReducedMotion } from "../_lib/media";
import { TESTIMONIALS } from "../_lib/testimonials";
import { RadioGroup } from "./controls";

const toTime = (date: string) => Date.parse(`${date} UTC`);
const AXIS_START = Date.UTC(2023, 2, 20);
const AXIS_END = Date.UTC(2026, 1, 10);
/** Position on the axis, from 0 to 1. */
const positionOf = (time: number) => (time - AXIS_START) / (AXIS_END - AXIS_START);
const toPercent = (position: number) => `${position * 100}%`;

const POSITIONS = TESTIMONIALS.map(({ date }) => positionOf(toTime(date)));
const LABELS = [
	{ text: "May 2023", position: POSITIONS[0]! },
	...[2024, 2025, 2026].map((year) => ({ text: String(year), position: positionOf(Date.UTC(year, 0, 1)) })),
];
const FACE_SPACE = 46;
const LANE_HEIGHT = 50;

/** Posts that are close in time hang lower, so that the faces do not cover each other. */
function packLanes(width: number) {
	const lastInLane: number[] = [];
	return POSITIONS.map((position) => {
		const x = position * width;
		let lane = 0;
		while (lastInLane[lane] !== undefined && x - lastInLane[lane]! < FACE_SPACE) lane++;
		lastInLane[lane] = x;
		return lane;
	});
}

export function Testimonials() {
	const [current, setCurrent] = useState(() => TESTIMONIALS.findIndex(({ handle }) => handle === "pontusab"));
	const [width, setWidth] = useState(1000);
	const axisRef = useRef<HTMLDivElement>(null);
	const scrollerRef = useRef<HTMLDivElement>(null);
	const lanes = useMemo(() => packLanes(width), [width]);
	const testimonial = TESTIMONIALS[current]!;
	const last = TESTIMONIALS.length - 1;

	const scrollToFace = (index: number, behavior: ScrollBehavior) => {
		const scroller = scrollerRef.current;
		const axis = axisRef.current;
		if (!scroller || !axis) return;
		scroller.scrollTo({ left: POSITIONS[index]! * axis.clientWidth - scroller.clientWidth / 2, behavior });
	};
	const show = (index: number) => {
		const next = clamp(index, 0, last);
		setCurrent(next);
		scrollToFace(next, prefersReducedMotion() ? "instant" : "smooth");
	};

	useLayoutEffect(() => {
		const axis = axisRef.current!;
		setWidth(axis.clientWidth);
		const observer = new ResizeObserver(() => setWidth(axis.clientWidth));
		observer.observe(axis);
		return () => observer.disconnect();
	}, []);

	// On a phone the axis is wider than the screen, so it opens on the current face.
	const openingRef = useRef(current);
	useEffect(() => scrollToFace(openingRef.current, "instant"), []);

	// Dragging along the axis picks the closest post in time, on devices with a mouse.
	const pickClosest = (event: PointerEvent<HTMLDivElement>) => {
		const box = event.currentTarget.getBoundingClientRect();
		const position = (event.clientX - box.left) / box.width;
		const distances = POSITIONS.map((other) => Math.abs(other - position));
		setCurrent(distances.indexOf(Math.min(...distances)));
	};

	return (
		<section className="people">
			<div className="wrap">
				<h2>What people have written since 2023</h2>
				<div className="quote" aria-live="polite">
					<blockquote className={testimonial.text.length > 150 ? "long" : undefined}>{testimonial.text}</blockquote>
				</div>
				<div className="byline">
					<p>
						<b>{testimonial.name}</b> on {testimonial.date}, <a href={testimonial.url}>read the original</a>
					</p>
					<div className="byline-steps">
						<button
							type="button"
							className="btn small hollow"
							aria-disabled={current === 0 || undefined}
							onClick={() => show(current - 1)}
						>
							Earlier
						</button>
						<button
							type="button"
							className="btn small hollow"
							aria-disabled={current === last || undefined}
							onClick={() => show(current + 1)}
						>
							Later
						</button>
					</div>
				</div>
				<div className="scroller" ref={scrollerRef}>
					<div
						ref={axisRef}
						className="axis"
						data-line="posts"
						style={{ height: 50 + (Math.max(...lanes) + 1) * LANE_HEIGHT }}
						onPointerDown={(event) => {
							if (event.pointerType !== "mouse" || (event.target as Element).closest("img")) return;
							event.preventDefault();
							event.currentTarget.setPointerCapture(event.pointerId);
							pickClosest(event);
						}}
						onPointerMove={(event) => {
							if (event.currentTarget.hasPointerCapture(event.pointerId)) pickClosest(event);
						}}
					>
						{LABELS.map(({ text, position }) => (
							<span key={text} className="year" style={{ left: toPercent(position) }}>
								{text}
							</span>
						))}
						{lanes.map((lane, i) => (
							<i
								key={TESTIMONIALS[i]!.url}
								className={i === current ? "stem on" : "stem"}
								style={{ left: toPercent(POSITIONS[i]!), height: 20 + lane * LANE_HEIGHT }}
							/>
						))}
						<RadioGroup
							label="Posts by date"
							optionClassName="face"
							value={String(current)}
							onChange={(index) => show(Number(index))}
							options={TESTIMONIALS.map(({ name, handle, date }, i) => ({
								value: String(i),
								ariaLabel: `${name}, ${date}`,
								style: {
									"left": toPercent(POSITIONS[i]!),
									"--stem": `${18 + lanes[i]! * LANE_HEIGHT}px`,
								} as CSSProperties,
								label: <img src={`/img/x/${handle}.jpg`} alt="" width={40} height={40} loading="lazy" />,
							}))}
						/>
					</div>
				</div>
			</div>
		</section>
	);
}
