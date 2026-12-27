import { clamp, closestLength, mix, roundedPath, tracePath, tween, type Point, type Sample } from "./geometry";
import { isNarrow, isPinned, isWide, prefersReducedMotion } from "./media";
import { failedStep, isRunning, timeScale, type Call } from "./run-action";

/*
 * One line follows a request down the whole page: it leaves the two fields, joins at the Send button, becomes the time
 * axis of the inspector, splits in two for the optimistic update, passes through every sponsor and ends as the outline
 * of the star.
 *
 * Components mark the elements the line has to meet with `data-line="name"`. This class measures them, draws the
 * line in an SVG behind the page, and reveals it as the page scrolls. It lives outside of React because it changes on
 * every frame.
 */

type SegmentId = "hero" | "inspector" | "screen" | "server";

type Segment = {
	id?: SegmentId;
	rest: SVGPathElement;
	drawn: SVGPathElement;
	samples: Sample[];
	length: number;
	/** Where the segment starts on the line. */
	offset: number;
	/** The second arm of a fork, which is drawn together with the next segment and does not add to the length. */
	isBranch: boolean;
	isInverted: boolean;
	shown: number;
};

type Box = { left: number; right: number; top: number; bottom: number; cx: number; cy: number };

/** Lengths on the hero segment: where it leaves the button, goes behind the code, comes out, and has passed the answer. */
type HeroStops = { y: number; exit: number; enter: number; leave: number; turn: number };

type InspectorAxis = {
	segment: Segment;
	top: number;
	y: number;
	left: number;
	right: number;
	/** Where the line leaves the axis. While a call runs, the clock takes this corner along. */
	cornerX: number;
	/** The points of the segment when it leaves the axis at `cornerX`. */
	route: (cornerX: number) => Point[];
	/** Length of the inspector segment at the moment the call stopped. */
	length: number;
	labels: HTMLElement[];
	remaining: SVGPathElement;
	end: SVGPathElement;
};

/** The line is drawn down to this part of the height of the window. */
const HEAD_POSITION = 0.62;
/** Where the line ends at the last step of the pinned stage, also as a part of the height of the window. */
const LAST_POSITION = 0.84;
/** Distance between the first line of the growing file and the wire above it. Keep in sync with `--wire-gap`. */
export const WIRE_GAP = 24;

/**
 * The section with the growing file. While its stage is pinned the page scrolls and the stage does not, so the distance
 * that the stage stays for does not count as a part of the line. The line goes through the stage just once, at the
 * speed that `first` and `last` ask for, and the stage draws this part by itself.
 */
type Stage = {
	section: HTMLElement;
	/** Length of the line at the top of the section. */
	start: number;
	height: number;
	/** How far the page scrolls while the stage is pinned. 0 when it never is. */
	extra: number;
	/** Where the first step starts and the last one ends, inside of the stage. */
	first: number;
	last: number;
};

/** The end of the line inside of the stage, which is negative above it. */
export type StageHead = { y: number; first: number; last: number; isPinned: boolean };

/** How far the corner stays ahead of the clock, so that the end of the line does not cut it. */
const CORNER_LEAD = 16;
const HEAD_RADIUS = 8;
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const CROSS = "M-6 -6L6 6M6 -6L-6 6";
const ARROW = "M2 -5L-3 0L2 5";

function setHidden(element: SVGElement | HTMLElement, isHidden: boolean) {
	element.style.visibility = isHidden ? "hidden" : "";
}

/** Draws the first part of an outline that has `pathLength={1}`. */
function drawOutline(path: SVGPathElement, progress: number) {
	path.style.strokeDasharray = `${progress} 1.1`;
	setHidden(path, progress < 0.004);
}

export class RequestLine {
	/** Horizontal position of the rail along the left margin. */
	railX = 12;

	#page: HTMLElement | null = null;
	#svg: SVGSVGElement | null = null;
	#listeners = new Set<() => void>();
	#call: Call | null = null;
	/** The visitor has run a call in the inspector. */
	#hasRunCall = false;

	#segments: Segment[] = [];
	#total = 0;
	#hero: HeroStops | null = null;
	#axis: InspectorAxis | null = null;
	#beads: { y: number; path: SVGPathElement }[] = [];
	#checkpoints: { y: number; circle: SVGCircleElement }[] = [];
	#sponsorGap: { path: SVGPathElement; length: number } | null = null;
	#head: SVGCircleElement | null = null;
	#markers: Record<"screen" | "server", SVGCircleElement> | null = null;
	#cardTop = 0;

	#stage: Stage | null = null;
	#stageListener: ((head: StageHead) => void) | null = null;

	/** How much of the line is drawn, without the distance that the stage is pinned for. */
	#length = 0;
	#pulse: number | null = null;
	#lastPulseId = 0;
	#hasAnswer = false;
	#isSponsoring = false;
	#frame = 0;
	#lastTime = 0;
	#layoutTimer: ReturnType<typeof setTimeout> | undefined;

	mount(page: HTMLElement, svg: SVGSVGElement) {
		this.#page = page;
		this.#svg = svg;

		const onScroll = () => this.#requestFrame();
		const onResize = () => this.#scheduleLayout();
		const observer = new ResizeObserver(onResize);
		observer.observe(page);
		window.addEventListener("scroll", onScroll, { passive: true });
		window.addEventListener("resize", onResize);
		void document.fonts.ready.then(onResize);
		this.layout();
		void this.#open();

		return () => {
			observer.disconnect();
			window.removeEventListener("scroll", onScroll);
			window.removeEventListener("resize", onResize);
			clearTimeout(this.#layoutTimer);
			cancelAnimationFrame(this.#frame);
			this.#frame = 0;
			this.#page = null;
			this.#svg = null;
		};
	}

	/** Calls `listener` after the line has been measured again. */
	subscribe(listener: () => void) {
		this.#listeners.add(listener);
		return () => {
			this.#listeners.delete(listener);
		};
	}

	/** Calls `listener` whenever the end of the line has moved. The stage uses it to draw its own part. */
	followStage(listener: (head: StageHead) => void) {
		this.#stageListener = listener;
		this.#requestFrame();
		return () => {
			this.#stageListener = null;
		};
	}

	/** Shows a call on the time axis of the inspector. Call it after the inspector has rendered that call. */
	inspect(call: Call) {
		const wasRunning = this.#call !== null && isRunning(this.#call);
		const isSameCall = this.#call?.id === call.id;
		this.#call = call;
		if (isRunning(call)) this.#hasRunCall = true;
		if (isRunning(call) && isSameCall) return;

		this.layout();
		// The line was drawn live until here, so it carries on from the moment the call stopped.
		if (wasRunning && this.#axis) this.#length = this.#skipStage(this.#axis.segment.offset + this.#axis.length);
		this.#requestFrame();
	}

	/** Draws the line up to the answer, which is there from the start. */
	async #open() {
		const hero = this.#hero;
		if (hero && !this.#hasAnswer && !prefersReducedMotion() && window.scrollY <= hero.y + 200) {
			const isLast = await this.#movePulse(0, hero.turn, 1100);
			if (!isLast) return;
		}
		this.#pulse = null;
		this.#hasAnswer = true;
		this.#requestFrame();
	}

	/** Moves the request from the fields through the Send button to the code, when the visitor can see it. */
	async sendRequest() {
		const hero = this.#hero;
		if (!hero || prefersReducedMotion() || window.scrollY > hero.y + 200) return;
		await this.#movePulse(0, hero.enter, 420);
	}

	/** Moves the request from the code to the answer, and leaves the line to the scroll position from there on. */
	async receiveAnswer() {
		const hero = this.#hero;
		if (hero && this.#pulse !== null) await this.#movePulse(hero.leave, hero.turn, 360);
		this.#pulse = null;
		this.#hasAnswer = true;
		this.#requestFrame();
	}

	/** Moves a dot between the fork and one of its two cards. */
	async ride(card: "screen" | "server", direction: "in" | "back", ms: number) {
		const marker = this.#markers?.[card];
		const segment = this.#segments.find(({ id }) => id === card);
		if (!marker || !segment || prefersReducedMotion()) return;
		const [from, to] = direction === "in" ? [0, this.#cardTop] : [this.#cardTop, 0];
		marker.setAttribute("opacity", "1");
		await tween(ms, (progress) => {
			const { x, y } = segment.drawn.getPointAtLength(mix(from, to, progress));
			marker.setAttribute("cx", String(x));
			marker.setAttribute("cy", String(y));
		});
		marker.setAttribute("opacity", "0");
	}

	/** Closes the gap between the last sponsor and the button. */
	setSponsoring(isSponsoring: boolean) {
		this.#isSponsoring = isSponsoring;
		if (this.#sponsorGap) {
			this.#sponsorGap.path.style.strokeDashoffset = String(isSponsoring ? 0 : this.#sponsorGap.length);
		}
	}

	#find(name: string) {
		return this.#page?.querySelector<HTMLElement>(`[data-line="${name}"]`) ?? null;
	}

	#findAll(name: string) {
		return [...(this.#page?.querySelectorAll<HTMLElement>(`[data-line="${name}"]`) ?? [])];
	}

	#scheduleLayout() {
		clearTimeout(this.#layoutTimer);
		const delay = this.#call && isRunning(this.#call) ? 400 : 30;
		this.#layoutTimer = setTimeout(() => this.layout(), delay);
	}

	#append<Name extends "path" | "circle">(name: Name, attributes: Record<string, string | number>) {
		const element = document.createElementNS(SVG_NAMESPACE, name);
		for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
		this.#svg?.append(element);
		return element;
	}

	#addSegment(points: Point[], options: { id?: SegmentId; isBranch?: boolean; isInverted?: boolean } = {}) {
		const { id, isBranch = false, isInverted = false } = options;
		const { d, samples } = tracePath(points);
		const suffix = isInverted ? " inverted" : "";
		const rest = this.#append("path", { d, class: `todo${suffix}` });
		const drawn = this.#append("path", { d, class: `done${suffix}` });
		const length = samples.at(-1)?.length ?? 0;
		const segment: Segment = {
			id,
			rest,
			drawn,
			samples,
			length,
			offset: this.#total,
			isBranch,
			isInverted,
			shown: -1,
		};
		if (!isBranch) this.#total += length;
		this.#segments.push(segment);
		return segment;
	}

	layout() {
		const page = this.#page;
		const svg = this.#svg;
		if (!page || !svg) return;

		const origin = page.getBoundingClientRect();
		const width = origin.width;
		const height = page.offsetHeight;
		const measure = (element: Element): Box => {
			const box = element.getBoundingClientRect();
			const left = box.left - origin.left;
			const right = box.right - origin.left;
			const top = box.top - origin.top;
			const bottom = box.bottom - origin.top;
			return { left, right, top, bottom, cx: (left + right) / 2, cy: (top + bottom) / 2 };
		};
		const box = (name: string) => {
			const element = this.#find(name);
			if (!element) throw new Error(`The request line needs an element with data-line="${name}"`);
			return measure(element);
		};

		const narrow = isNarrow();
		const wide = isWide();
		const column = box("column");
		const rail = Math.round(column.left - (narrow ? 18 : wide ? 34 : 28));
		const farRail = Math.round(wide ? column.right + 32 : width - 14);
		this.railX = rail;

		svg.textContent = "";
		svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
		svg.style.height = `${height}px`;
		this.#segments = [];
		this.#total = 0;

		// Both fields lead to the button. The request leaves it, passes behind the code and comes back with the answer.
		const send = box("send");
		const code = box("code");
		const answer = box("answer");
		const inspector = box("inspector");
		const sendY = Math.round(send.cy);
		const join = (field: Box): Point[] => {
			const x = (field.right + send.left) / 2;
			const radius = (send.left - field.right) / 2;
			return [
				[field.right, field.cy],
				[x, field.cy, radius],
				[x, sendY, radius],
			];
		};
		this.#addSegment([...join(box("email")), [send.left, sendY]], { isBranch: true });
		const nameJoin = join(box("name"));
		if (narrow) {
			const y = code.bottom + 14;
			const { samples } = this.#addSegment(
				[...nameJoin, [send.cx, sendY], [send.cx, y], [rail, y], [rail, inspector.top]],
				{ id: "hero" }
			);
			const leave = closestLength(samples, send.cx, code.bottom);
			this.#hero = {
				y: sendY,
				exit: closestLength(samples, send.cx, send.bottom),
				enter: closestLength(samples, send.cx, code.top),
				leave,
				turn: leave + send.cx - rail + 40,
			};
		} else {
			const x = wide ? Math.round((code.right + answer.left) / 2) : code.left + 40;
			const y = Math.round(wide ? box("before").top + 72 : answer.top - 18);
			const { samples } = this.#addSegment([...nameJoin, [x, sendY], [x, y], [rail, y], [rail, inspector.top]], {
				id: "hero",
			});
			const exit = closestLength(samples, send.right, sendY);
			this.#hero = {
				y: sendY,
				exit,
				enter: closestLength(samples, code.left, sendY),
				leave: wide ? closestLength(samples, code.right, sendY) : closestLength(samples, code.left, y),
				turn: wide ? exit + x - send.right + 72 : closestLength(samples, rail, y) + 90,
			};
		}

		this.#layoutStage(box("write"), rail);
		const inspectorExit = this.#layoutInspector(inspector, rail, measure);

		// The optimistic update: the same click reaches the screen and the server.
		const fork = box("fork");
		const screen = box("screen");
		const server = box("server");
		const forkX = Math.round((screen.right + server.left) / 2);
		const forkY = Math.round(fork.top + (narrow ? 34 : 48));
		const joinY = Math.round(Math.max(screen.bottom, server.bottom) + 26);
		const approachY = wide ? Math.round(box("ahead").top + 70) : forkY - 26;
		this.#addSegment([
			[inspectorExit, inspector.bottom],
			[inspectorExit, approachY],
			[forkX, approachY],
			[forkX, forkY],
		]);
		const arm = (x: number): Point[] => [
			[forkX, forkY],
			[forkX, forkY + 32],
			[x, forkY + 32],
			[x, joinY],
			[forkX, joinY],
			[forkX, joinY + 12],
		];
		const screenX = Math.round(screen.cx);
		this.#addSegment(arm(Math.round(server.cx)), { id: "server", isBranch: true });
		const screenArm = this.#addSegment(arm(screenX), { id: "screen" });
		this.#cardTop = closestLength(screenArm.samples, screenX, screen.top);

		// The queue, then the time axis of the posts.
		const queue = box("queue");
		const gate = box("gate");
		const queueY = Math.round(queue.cy);
		const afterFork = narrow ? joinY + 22 : Math.round(box("news").bottom + 14);
		const postsY = Math.round(box("posts").top + 32);
		const turnX = wide ? farRail : Math.round(gate.cx);
		const turnY = wide ? Math.round(box("integrations").top + 60) : Math.round(gate.bottom + (narrow ? 16 : 24));
		this.#addSegment([
			[forkX, joinY + 12],
			[forkX, afterFork],
			[rail, afterFork],
			[rail, queueY],
			[turnX, queueY],
			[turnX, turnY],
			[rail, turnY],
			[rail, postsY],
			[farRail, postsY],
		]);

		this.#layoutSponsors(farRail, postsY, box, measure);

		// The steps of the growing file on a phone, where they follow each other down the line.
		const previous = this.#checkpoints;
		this.#checkpoints = this.#findAll("checkpoint")
			.filter((element) => element.offsetParent !== null)
			.map((element, i) => {
				const y = Math.round(measure(element).top + Number.parseFloat(getComputedStyle(element).lineHeight) / 2);
				const circle = this.#append("circle", { class: "checkpoint", r: 4, cx: rail, cy: y });
				// A new circle that starts out empty would fade to filled again every time the page changes its height.
				circle.toggleAttribute("data-reached", previous[i]?.circle.hasAttribute("data-reached") ?? false);
				return { y, circle };
			});

		this.#head = this.#append("circle", { class: "mark", r: 7 });
		this.#markers = {
			screen: this.#append("circle", { class: "mark", r: 7, opacity: 0 }),
			server: this.#append("circle", { class: "mark", r: 7, opacity: 0 }),
		};

		for (const listener of this.#listeners) listener();
		this.#requestFrame();
	}

	/** Finds the growing file on the hero segment, which goes straight down behind it. */
	#layoutStage(write: Box, rail: number) {
		const section = this.#find("write");
		const stage = this.#find("stage");
		const file = this.#find("file");
		const hero = this.#segments.find(({ id }) => id === "hero");
		if (!section || !stage || !file || !hero) return;
		const fileTop = file.getBoundingClientRect().top - stage.getBoundingClientRect().top;
		const nav = window.innerHeight - stage.offsetHeight;
		this.#stage = {
			section,
			start: closestLength(hero.samples, rail, write.top),
			height: stage.offsetHeight,
			extra: isPinned() ? section.offsetHeight - stage.offsetHeight : 0,
			// Where the wire to the note leaves.
			first: Math.round(fileTop) - WIRE_GAP,
			last: Math.round(window.innerHeight * LAST_POSITION - nav),
		};
	}

	/** From a length on the drawing to the length that is animated. */
	#skipStage(length: number) {
		const stage = this.#stage;
		if (!stage || length <= stage.start + stage.height) return length;
		return Math.max(stage.start + stage.height, length - stage.extra);
	}

	/** The opposite of `#skipStage`. */
	#addStage(length: number) {
		const stage = this.#stage;
		return stage && length > stage.start + stage.height ? length + stage.extra : length;
	}

	/** The line becomes the time axis, then goes through whichever part of the result was filled. */
	#layoutInspector(inspector: Box, rail: number, measure: (element: Element) => Box) {
		const ticks = this.#find("ticks");
		const branches = this.#find("branches");
		const ways = this.#find("ways");
		const call = this.#call;
		const previousCornerX = this.#axis?.cornerX;
		this.#axis = null;
		if (!ticks || !branches || !ways || !call) {
			const points: Point[] = [
				[rail, inspector.top],
				[rail, inspector.bottom],
			];
			this.#addSegment(points, { isInverted: true });
			return rail;
		}

		const axis = measure(ticks);
		const column = measure(branches);
		const side = measure(ways);
		const filled = branches.querySelector('[data-line="filled-branch"]');
		const y = Math.round(axis.top + 14);
		const endX = Math.round(axis.left + ((call.duration ?? 0) / timeScale(call)) * (axis.right - axis.left));
		// A new call starts from the route of the one before it.
		const cornerX = isRunning(call) ? (previousCornerX ?? endX + CORNER_LEAD) : endX;
		const branchY = Math.round((filled ? measure(filled) : column).top + 22);
		const start = (x: number): Point[] => [
			[rail, inspector.top],
			[rail, y],
			[x, y],
			[x, y + 40],
		];

		let exit = rail;
		let end: Point[];
		if (isWide()) {
			const enterX = Math.round((axis.right + 98 + column.left) / 2 + 8);
			exit = Math.round((column.right + side.left) / 2);
			end = [
				[enterX, y + 40],
				[enterX, branchY],
				[exit, branchY],
				[exit, inspector.bottom],
			];
		} else {
			const enterX = Math.round(isNarrow() ? column.right + 16 : (column.right + side.left) / 2);
			end = [
				[enterX, y + 40],
				[enterX, branchY],
				[rail, branchY],
				[rail, inspector.bottom],
			];
		}
		const route = (x: number) => [...start(x), ...end];
		const segment = this.#addSegment(route(cornerX), { id: "inspector", isInverted: true });

		const endMark = !isRunning(call) && failedStep(call) ? (call.kind === "navigation" ? ARROW : CROSS) : "";
		this.#axis = {
			segment,
			top: inspector.top,
			y,
			left: axis.left,
			right: axis.right,
			cornerX,
			route,
			length: closestLength(segment.samples, endX, y),
			labels: [...ticks.querySelectorAll<HTMLElement>("u")],
			remaining: this.#append("path", { class: "dots inverted" }),
			end: this.#append("path", { d: endMark, class: "done inverted", transform: `translate(${endX} ${y})` }),
		};
		this.#clearCorner(this.#axis);
		return exit;
	}

	/** The line goes down at the corner, so the dots start after it and the number that it would cross is hidden. */
	#clearCorner({ cornerX, y, left, right, labels, remaining }: InspectorAxis) {
		remaining.setAttribute("d", `M${cornerX + 14} ${y}L${Math.max(cornerX + 15, right)} ${y}`);
		labels.forEach((label, i) => {
			const x = mix(left, right, i / (labels.length - 1));
			setHidden(label, Math.abs(x - cornerX) < 24);
		});
	}

	/** Every sponsor is a stop on the line, and so is the button, up to the big star. */
	#layoutSponsors(farRail: number, postsY: number, box: (name: string) => Box, measure: (element: Element) => Box) {
		const narrow = isNarrow();
		const stops = this.#findAll("stop").map(measure);
		const become = box("become");
		const x = Math.round(become.cx);
		const topY = Math.round(box("sponsors").top + (narrow ? 40 : 62));
		this.#addSegment([
			[farRail, postsY],
			[farRail, topY],
			[x, topY],
			[x, (stops[0] ?? become).top - 16],
		]);
		stops.forEach((stop, i) => {
			const next = stops[i + 1];
			if (!next) return;
			this.#addSegment([
				[x, stop.bottom + 12],
				[x, next.top - 12],
			]);
		});

		// Avatars in the same row are joined like beads on a string.
		const rows = this.#findAll("sponsor-row").flatMap((row) => {
			const byTop = new Map<number, Box[]>();
			for (const element of row.querySelectorAll('[data-line="bead"]')) {
				const bead = measure(element);
				const top = Math.round(bead.top);
				byTop.set(top, [...(byTop.get(top) ?? []), bead]);
			}
			return [...byTop.values()];
		});
		this.#beads = rows.flatMap((row) => {
			const first = row[0];
			const last = row.at(-1);
			if (!first || !last || first === last) return [];
			const d = roundedPath([
				[first.cx, first.cy],
				[last.cx, first.cy],
			]);
			return [{ y: first.cy, path: this.#append("path", { d, class: "done", opacity: 0 }) }];
		});

		// The last part stays open until somebody reaches for the button.
		const lastStop = stops.at(-1) ?? become;
		const gap = Math.max(0, become.top - lastStop.bottom - 26);
		const gapPath = `M${x} ${lastStop.bottom + 14}L${x} ${lastStop.bottom + 14 + gap}`;
		this.#append("path", { d: gapPath, class: "open" });
		const closing = this.#append("path", { d: gapPath, class: "closing" });
		closing.style.strokeDasharray = String(gap);
		this.#sponsorGap = { path: closing, length: gap };
		this.setSponsoring(this.#isSponsoring);

		// The drawing of the star is 280 wide, and its left tip is where the outline starts.
		const star = box("star-shape");
		const unit = (star.right - star.left) / 280;
		const tipX = star.cx - 138 * unit * Math.cos(Math.PI / 10);
		const tipY = star.top + (144 - 138 * Math.sin(Math.PI / 10)) * unit;
		const start: Point = [x, box("sponsor-terms").bottom + 14];
		if (isWide()) {
			this.#addSegment([start, [x, tipY], [tipX, tipY]]);
			return;
		}
		const endingY = Math.round(box("ending").top + (narrow ? 54 : 70));
		const downX = narrow ? this.railX : Math.round(star.left - 34);
		this.#addSegment([start, [x, endingY], [downX, endingY], [downX, tipY], [tipX, tipY]]);
	}

	/** A new pulse replaces the one that is still moving, whose promise then resolves with false. */
	async #movePulse(from: number, to: number, ms: number) {
		const id = ++this.#lastPulseId;
		await tween(ms, (progress) => {
			if (id !== this.#lastPulseId) return;
			this.#pulse = mix(from, to, progress);
			this.#requestFrame();
		});
		return id === this.#lastPulseId;
	}

	#requestFrame() {
		if (this.#frame || !this.#svg) return;
		this.#frame = requestAnimationFrame((time) => {
			const delta = Math.min(50, this.#lastTime ? time - this.#lastTime : 16);
			this.#lastTime = time;
			this.#frame = 0;
			if (this.#draw(delta)) this.#requestFrame();
			else this.#lastTime = 0;
		});
	}

	/** Returns true while there is something left to move. */
	#draw(delta: number) {
		if (!this.#page || !this.#hero || !this.#head) return false;
		if (this.#call && isRunning(this.#call) && this.#axis) {
			this.#followClock(this.#axis, this.#call, delta);
			this.#drawLine();
			return true;
		}

		const viewHeight = window.innerHeight;
		const below = document.documentElement.scrollHeight - window.scrollY - viewHeight;

		const target = this.#targetLength(viewHeight, below);
		if (this.#pulse !== null) this.#length = this.#pulse;
		else {
			const gap = target - this.#length;
			if (prefersReducedMotion() || Math.abs(gap) > 6000 || Math.abs(gap) < 0.5) this.#length = target;
			else {
				const eased = Math.abs(gap) * (1 - Math.exp(-delta / 110));
				const fastest = (Math.max(1500, Math.abs(gap) * 3.5) * delta) / 1000;
				this.#length += Math.sign(gap) * Math.min(eased, fastest);
			}
		}

		this.#drawLine();
		this.#drawBigStar(viewHeight, below);
		return this.#pulse !== null || Math.abs(target - this.#length) > 0.5;
	}

	#targetLength(viewHeight: number, below: number) {
		const hero = this.#hero!;
		if (!this.#hasAnswer && window.scrollY <= hero.y) return 0;
		if (below < viewHeight * 0.22) return this.#skipStage(this.#total);
		const pageTop = this.#page!.getBoundingClientRect().top;
		const nearEnd = clamp(1 - below / viewHeight);
		const stage = this.#stage;
		if (!stage?.extra) {
			return Math.max(hero.turn, this.#lengthAt(viewHeight * mix(HEAD_POSITION, 0.94, nearEnd) - pageTop));
		}

		const { top, bottom } = stage.section.getBoundingClientRect();
		const stageTop = clamp(viewHeight - stage.height, top, bottom - stage.height);
		const headY =
			this.#headAroundStage(stage, viewHeight, top, bottom) ?? viewHeight * mix(HEAD_POSITION, 0.94, nearEnd);
		const y = headY - stageTop;
		if (y >= 0 && y <= stage.height) return Math.max(hero.turn, stage.start + y);
		return Math.max(hero.turn, this.#skipStage(this.#lengthAt(headY - pageTop)));
	}

	/**
	 * Height in the window where the line ends around the pinned stage: it slows down to arrive at the first step when
	 * the stage stops, moves from step to step while it is pinned, and returns to the usual height after it.
	 */
	#headAroundStage(stage: Stage, viewHeight: number, top: number, bottom: number) {
		const nav = viewHeight - stage.height;
		const usual = viewHeight * HEAD_POSITION;
		const approach = viewHeight * 0.8;
		if (top >= nav + approach) return null;
		if (top > nav) return mix(nav + stage.first, usual, (top - nav) / approach);
		if (bottom > viewHeight) return nav + mix(stage.first, stage.last, (nav - top) / stage.extra);
		const left = (viewHeight - bottom) / (viewHeight * 0.6);
		return left < 1 ? mix(nav + stage.last, usual, left) : null;
	}

	/** The furthest point of the line that is not below `y`. */
	#lengthAt(y: number) {
		for (const segment of this.#segments) {
			if (segment.isBranch) continue;
			const { samples, offset, length } = segment;
			const bottom = samples.at(-1)!.y;
			if (y >= bottom) continue;
			// The axis is drawn in one go as soon as it comes into view. After a call from here the bottom of the window is
			// enough, or else the line would go back to where it was before the call.
			if (this.#axis?.segment === segment) {
				const early = this.#hasRunCall ? window.innerHeight * (1 - HEAD_POSITION) : 30;
				return y >= this.#axis.y - early ? offset + length : offset + Math.max(0, y - this.#axis.top);
			}
			if (y < samples[0]!.y) return offset;
			let low = 0;
			let high = samples.length - 1;
			while (low < high) {
				const middle = (low + high + 1) >> 1;
				if (samples[middle]!.y <= y) low = middle;
				else high = middle - 1;
			}
			const from = samples[low]!;
			const to = samples[low + 1]!;
			return offset + mix(from.length, to.length, (y - from.y) / (to.y - from.y));
		}
		return this.#total;
	}

	#drawLine() {
		const main = this.#segments.filter((segment) => !segment.isBranch);
		const fork = main.find((segment) => segment.id === "screen");
		const length = this.#addStage(this.#length);
		const current = main.find((segment) => length <= segment.offset + segment.length) ?? main.at(-1);
		if (!fork || !current || !this.#head) return;

		for (const segment of this.#segments) {
			const shown = clamp(length - segment.offset, 0, segment.length);
			if (shown === segment.shown) continue;
			segment.shown = shown;
			segment.drawn.style.strokeDasharray = `${shown} ${segment.length + 9}`;
			setHidden(segment.drawn, shown === 0);
		}
		if (this.#axis) {
			const hasStopped = length >= this.#axis.segment.offset + this.#axis.length - 4;
			setHidden(this.#axis.end, !hasStopped);
		}

		const { x, y } = current.drawn.getPointAtLength(length - current.offset);
		const isComplete = length >= this.#total - 1;
		for (const bead of this.#beads) {
			const isReached = length > fork.offset && (isComplete || y >= bead.y - 40);
			bead.path.setAttribute("opacity", isReached ? "1" : "0");
		}

		for (const checkpoint of this.#checkpoints) checkpoint.circle.toggleAttribute("data-reached", y >= checkpoint.y);

		const stage = this.#stage;
		const stageY = stage ? this.#length - stage.start : 0;
		// There is only one dot. The stage has it from the moment it would touch the dot of the page.
		const isOnStage = stage !== null && stage.extra > 0 && stageY > -HEAD_RADIUS && stageY < stage.height + HEAD_RADIUS;
		this.#moveHead(x, y, current.isInverted, !isComplete && !isOnStage && length > this.#hero!.exit);
		if (stage) this.#stageListener?.({ y: stageY, first: stage.first, last: stage.last, isPinned: stage.extra > 0 });
	}

	/**
	 * While a call runs, the line ends wherever the clock is. The rest of its route stays visible, and its corner moves from
	 * where the last call stopped to the clock, so that it is already in place when this call stops.
	 */
	#followClock(axis: InspectorAxis, call: Call, delta: number) {
		const elapsed = performance.now() - call.startedAt;
		const x = Math.min(axis.right, axis.left + (elapsed / timeScale(call)) * (axis.right - axis.left));
		const eased = prefersReducedMotion() ? x : mix(axis.cornerX, x, 1 - Math.exp(-delta / 45));
		axis.cornerX = Math.max(x + CORNER_LEAD, eased);

		const { segment } = axis;
		const { d, samples } = tracePath(axis.route(axis.cornerX));
		segment.rest.setAttribute("d", d);
		segment.drawn.setAttribute("d", d);
		segment.samples = samples;
		this.#clearCorner(axis);
		this.#length = this.#skipStage(segment.offset + closestLength(samples, x, axis.y));
	}

	#moveHead(x: number, y: number, isInverted: boolean, isVisible: boolean) {
		const head = this.#head;
		if (!head) return;
		head.setAttribute("cx", String(x));
		head.setAttribute("cy", String(y));
		head.setAttribute("class", isInverted ? "mark inverted" : "mark");
		head.style.opacity = isVisible ? "1" : "0";
	}

	#drawBigStar(viewHeight: number, below: number) {
		// The big star starts once the line has arrived at its tip.
		const bigStar = this.#page?.querySelector<SVGPathElement>('[data-line="big-star"]');
		const hasArrived = this.#addStage(this.#length) >= this.#total - 60;
		if (bigStar) drawOutline(bigStar, hasArrived ? clamp(1 - (below - viewHeight * 0.02) / (viewHeight * 0.2)) : 0);
	}
}
