import { prefersReducedMotion } from "./media";

/** `radius` overrides the corner radius of the whole path for one point, and must fit between its neighbours. */
export type Point = readonly [x: number, y: number, radius?: number];

export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));
export const mix = (from: number, to: number, progress: number) => from + (to - from) * progress;
export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export type Sample = { length: number; x: number; y: number };

const CORNER_SAMPLES = 8;

/**
 * Builds a path of straight segments with rounded corners. The samples are points along it that can be joined by
 * straight lines, to translate between positions on the page and lengths on the path without asking the browser.
 */
export function tracePath(points: readonly Point[], radius = 16) {
	const samples: Sample[] = [];
	const addSample = (x: number, y: number) => {
		const previous = samples.at(-1);
		const length = previous ? previous.length + Math.hypot(x - previous.x, y - previous.y) : 0;
		samples.push({ length, x, y });
	};

	let d = "";
	points.forEach(([x, y, ownRadius], i) => {
		const previous = points[i - 1];
		const next = points[i + 1];
		if (!previous || !next) {
			d += `${previous ? "L" : "M"}${x} ${y}`;
			addSample(x, y);
			return;
		}

		const before = Math.hypot(x - previous[0], y - previous[1]);
		const after = Math.hypot(next[0] - x, next[1] - y);
		const r = ownRadius ?? Math.min(radius, before / 2, after / 2);
		if (r === 0) {
			d += `L${x} ${y}`;
			addSample(x, y);
			return;
		}
		const startX = x - ((x - previous[0]) / before) * r;
		const startY = y - ((y - previous[1]) / before) * r;
		const endX = x + ((next[0] - x) / after) * r;
		const endY = y + ((next[1] - y) / after) * r;
		d += `L${startX} ${startY}Q${x} ${y} ${endX} ${endY}`;
		for (let step = 0; step <= CORNER_SAMPLES; step++) {
			const t = step / CORNER_SAMPLES;
			addSample(mix(mix(startX, x, t), mix(x, endX, t), t), mix(mix(startY, y, t), mix(y, endY, t), t));
		}
	});
	return { d, samples };
}

export const roundedPath = (points: readonly Point[], radius?: number) => tracePath(points, radius).d;

/** A five pointed star. `start` picks the corner where the outline begins, so that it can be drawn from there. */
export function starPath(cx: number, cy: number, radius: number, start = 0) {
	const corners = Array.from({ length: 10 }, (_, i) => {
		const angle = -Math.PI / 2 + ((i + start) * Math.PI) / 5;
		const r = i % 2 === 0 ? radius : radius * 0.46;
		return `${(cx + Math.cos(angle) * r).toFixed(2)} ${(cy + Math.sin(angle) * r).toFixed(2)}`;
	});
	return `M${corners.join("L")}Z`;
}

/** Length of the point of a traced path that is closest to a position. */
export function closestLength(samples: readonly Sample[], x: number, y: number) {
	let best = 0;
	let bestDistance = Infinity;
	samples.forEach((from, i) => {
		const to = samples[i + 1] ?? from;
		const size = to.length - from.length;
		const along = size === 0 ? 0 : ((x - from.x) * (to.x - from.x) + (y - from.y) * (to.y - from.y)) / size;
		const offset = clamp(along, 0, size);
		const t = size === 0 ? 0 : offset / size;
		const distance = Math.hypot(mix(from.x, to.x, t) - x, mix(from.y, to.y, t) - y);
		if (distance < bestDistance) {
			best = from.length + offset;
			bestDistance = distance;
		}
	});
	return best;
}

/** Calls `onFrame` with an eased progress from 0 to 1. Jumps to the end with reduced motion. */
export function tween(ms: number, onFrame: (progress: number) => void) {
	if (prefersReducedMotion()) {
		onFrame(1);
		return Promise.resolve();
	}
	return new Promise<void>((resolve) => {
		const start = performance.now();
		const step = (time: number) => {
			const t = clamp((time - start) / ms);
			onFrame(t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2);
			if (t < 1) requestAnimationFrame(step);
			else resolve();
		};
		requestAnimationFrame(step);
	});
}
