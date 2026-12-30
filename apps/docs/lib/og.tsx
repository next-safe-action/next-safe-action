import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { ReactNode } from "react";
import { tokenize } from "@/app/(home)/_components/code";
import { roundedPath, type Point } from "@/app/(home)/_lib/geometry";
import { OG_SIZE } from "./og-size";
import { fetchSponsors } from "./remote-data";

/** The dark colours of the landing page, see `landing.css`. */
export const OG_COLORS = {
	bg: "#000",
	fg: "#fff",
	soft: "#b4b4b4",
	faint: "#8c8c8c",
	panel: "#131313",
	wait: "#3a3a3a",
};

const FONTS = [
	{ name: "Geist", weight: 400, file: "Geist-Regular.ttf" },
	{ name: "Geist", weight: 500, file: "Geist-Medium.ttf" },
	{ name: "Geist Mono", weight: 400, file: "GeistMono-Regular.ttf" },
	{ name: "Geist Mono", weight: 500, file: "GeistMono-Medium.ttf" },
] as const;

/** The image types that the renderer draws. */
const SYMBOL_TYPES = ["image/svg+xml", "image/png", "image/jpeg"];

/**
 * The premier and special sponsors, with their symbol as data. It is not the logo, which can already say "Sponsored by".
 * A sponsor whose symbol cannot be read is left out, because the renderer would fail and the whole image with it.
 */
async function loadLargestSponsors() {
	const { premier = [], special = [] } = (await fetchSponsors()) ?? {};
	const sponsors = await Promise.all(
		[...premier, ...special].map(async ({ login, name, image }) => {
			try {
				const res = await fetch(image);
				const type = res.headers.get("content-type")?.split(";")[0] ?? "";
				if (!res.ok || !SYMBOL_TYPES.includes(type)) throw new Error(`HTTP ${res.status}, ${type}`);
				const data = Buffer.from(await res.arrayBuffer()).toString("base64");
				return [{ login, name, src: `data:${type};base64,${data}` }];
			} catch (e) {
				console.error(`[og] no symbol for ${login}:`, e);
				return [];
			}
		})
	);
	return sponsors.flat();
}

/** The premier and special sponsors, at the top right, on the line of the brand. More than three show without a name. */
function OgSponsors({ sponsors }: { sponsors: { login: string; name: string; src: string }[] }) {
	return (
		<div
			style={{
				display: "flex",
				alignItems: "center",
				gap: 24,
				position: "absolute",
				right: 72,
				top: 57,
				height: 48,
				fontSize: 22,
				color: OG_COLORS.faint,
			}}
		>
			{oneLine("Sponsored by")}
			{sponsors.map(({ login, name, src }) => (
				<div key={login} style={{ display: "flex", alignItems: "center", gap: 12 }}>
					<img src={src} alt="" width={40} height={40} style={{ borderRadius: 9, objectFit: "contain" }} />
					{sponsors.length <= 3 && (
						<div style={{ fontSize: 26, fontWeight: 500, letterSpacing: "-0.03em", color: OG_COLORS.fg }}>
							{oneLine(name)}
						</div>
					)}
				</div>
			))}
		</div>
	);
}

/** Renders an image with the look of the landing page and the largest sponsors. An element with more than one child needs `display: flex`. */
export async function renderOgImage(children: ReactNode) {
	const [sponsors, fonts] = await Promise.all([
		loadLargestSponsors(),
		Promise.all(
			FONTS.map(async ({ file, ...font }) => ({
				...font,
				data: await readFile(join(process.cwd(), "assets/fonts", file)),
			}))
		),
	]);
	return new ImageResponse(
		<div
			style={{
				display: "flex",
				position: "relative",
				width: "100%",
				height: "100%",
				background: OG_COLORS.bg,
				color: OG_COLORS.fg,
				fontFamily: "Geist",
			}}
		>
			{children}
			{sponsors.length > 0 && <OgSponsors sponsors={sponsors} />}
		</div>,
		{ ...OG_SIZE, fonts }
	);
}

/** Keeps text on one line. The renderer measures words without their kerning, so spaces that can wrap get uneven. */
export const oneLine = (text: string) => text.replaceAll(" ", "\u00a0");

/** The logo and the name of the library. */
export function OgBrand({ x, y }: { x: number; y: number }) {
	return (
		<div style={{ display: "flex", alignItems: "center", gap: 16, position: "absolute", left: x, top: y }}>
			<svg width="53" height="42" viewBox="0 0 315 248" fill="none">
				<path
					d="M156.957 210C158.326 210 160.464 209.49 162.687 208.385C210.494 181.607 227 170.385 227 139.867V75.7693C227 67.0131 223.151 64.2079 216.053 61.2326C206.047 57.1518 173.976 45.6757 164.056 42.1904C161.747 41.5103 159.437 41 156.957 41C154.562 41 152.253 41.5103 149.944 42.1904C140.024 45.7606 107.953 57.237 97.9468 61.2326C90.8485 64.1227 87 67.0131 87 75.7693V139.867C87 170.385 103.591 181.521 151.313 208.385C153.536 209.49 155.589 210 156.957 210ZM126.939 153.553V120.569C126.939 115.044 129.077 112.153 133.609 111.473V101.272C133.609 85.6303 143.103 75.0892 156.957 75.0892C170.897 75.0892 180.305 85.6303 180.305 101.272V111.388C184.923 112.069 187.061 114.959 187.061 120.569V153.553C187.061 159.929 184.239 162.904 178.252 162.904H135.662C129.761 162.904 126.939 159.929 126.939 153.553ZM142.59 111.304L171.41 111.218V100.337C171.41 90.306 165.68 83.6749 156.957 83.6749C148.32 83.6749 142.59 90.306 142.59 100.337V111.304Z"
					fill="white"
				/>
				<path
					d="M0 124.387V112.375C13.3638 112.375 22.6865 110.115 27.968 105.594C33.3295 101.073 36.0103 93.5167 36.0103 82.925V51.925C36.0103 43.0125 37.0506 35.2948 39.1312 28.7719C41.2918 22.249 44.7728 16.8563 49.5742 12.5938C54.3755 8.33126 60.7774 5.16668 68.7797 3.10001C76.7819 1.03334 86.6648 0 98.4281 0V18.9875C89.1455 18.9875 81.8234 20.15 76.4619 22.475C71.1803 24.8 67.4193 28.4167 65.1786 33.325C63.018 38.1688 61.9377 44.3688 61.9377 51.925V90.675C61.9377 95.7125 61.0975 100.298 59.417 104.431C57.8165 108.565 54.8157 112.117 50.4144 115.088C46.0131 118.058 39.7314 120.351 31.569 121.966C23.4867 123.58 12.9637 124.387 0 124.387ZM98.4281 248C86.6648 248 76.7819 246.967 68.7797 244.9C60.7774 242.833 54.3755 239.669 49.5742 235.406C44.7728 231.144 41.2918 225.751 39.1312 219.228C37.0506 212.705 36.0103 204.988 36.0103 196.075V165.075C36.0103 154.483 33.3295 146.927 27.968 142.406C22.6865 137.885 13.3638 135.625 0 135.625V123.613C12.9637 123.613 23.4867 124.42 31.569 126.034C39.7314 127.649 46.0131 129.942 50.4144 132.912C54.8157 135.883 57.8165 139.435 59.417 143.569C61.0975 147.702 61.9377 152.287 61.9377 157.325V196.075C61.9377 203.631 63.018 209.831 65.1786 214.675C67.4193 219.519 71.1803 223.103 76.4619 225.428C81.8234 227.818 89.1455 229.012 98.4281 229.012V248ZM0 135.625V112.375H28.3281V135.625H0Z"
					fill="white"
				/>
				<path
					d="M315 123.613V135.625C301.636 135.625 292.274 137.885 286.912 142.406C281.63 146.927 278.99 154.483 278.99 165.075V196.075C278.99 204.988 277.909 212.705 275.749 219.228C273.668 225.751 270.227 231.144 265.426 235.406C260.624 239.669 254.223 242.833 246.22 244.9C238.218 246.967 228.335 248 216.572 248V229.012C225.855 229.012 233.137 227.818 238.418 225.428C243.78 223.103 247.541 219.519 249.701 214.675C251.942 209.831 253.062 203.631 253.062 196.075V157.325C253.062 152.287 253.863 147.702 255.463 143.569C257.143 139.435 260.184 135.883 264.586 132.912C268.987 129.942 275.229 127.649 283.311 126.034C291.473 124.42 302.036 123.613 315 123.613ZM216.572 0C228.335 0 238.218 1.03334 246.22 3.10001C254.223 5.16668 260.624 8.33126 265.426 12.5938C270.227 16.8563 273.668 22.249 275.749 28.7719C277.909 35.2948 278.99 43.0125 278.99 51.925V82.925C278.99 93.5167 281.63 101.073 286.912 105.594C292.274 110.115 301.636 112.375 315 112.375V124.387C302.036 124.387 291.473 123.58 283.311 121.966C275.229 120.351 268.987 118.058 264.586 115.088C260.184 112.117 257.143 108.565 255.463 104.431C253.863 100.298 253.062 95.7125 253.062 90.675V51.925C253.062 44.3688 251.942 38.1688 249.701 33.325C247.541 28.4167 243.78 24.8 238.418 22.475C233.137 20.15 225.855 18.9875 216.572 18.9875V0ZM315 112.375V135.625H286.672V112.375H315Z"
					fill="white"
				/>
			</svg>
			<div style={{ fontSize: 30, fontWeight: 500, letterSpacing: "-0.03em" }}>next-safe-action</div>
		</div>
	);
}

/** The request line of the landing page: drawn as far as the dot, and waiting after it. */
export function OgLine({ drawn, waiting }: { drawn: Point[]; waiting: Point[] }) {
	const [x, y] = drawn.at(-1)!;
	return (
		<svg
			{...OG_SIZE}
			viewBox={`0 0 ${OG_SIZE.width} ${OG_SIZE.height}`}
			fill="none"
			strokeWidth="3"
			style={{ position: "absolute", left: 0, top: 0 }}
		>
			<path d={roundedPath(waiting, 20)} stroke={OG_COLORS.wait} />
			<path d={roundedPath(drawn, 20)} stroke={OG_COLORS.fg} />
			<circle cx={x} cy={y} r="11" fill={OG_COLORS.fg} />
		</svg>
	);
}

export function OgCode({ children, fontSize, lineHeight }: { children: string; fontSize: number; lineHeight: number }) {
	return (
		<div style={{ display: "flex", flexDirection: "column", fontFamily: "Geist Mono", fontSize }}>
			{children.split("\n").map((line, i) => (
				<div key={i} style={{ display: "flex", height: lineHeight, alignItems: "center", whiteSpace: "pre" }}>
					{tokenize(line).map(({ text, className }, j) => (
						<span
							key={j}
							style={{
								color: className && className !== "code-string" ? OG_COLORS.faint : OG_COLORS.fg,
								fontWeight: className === "code-string" ? 500 : 400,
							}}
						>
							{text}
						</span>
					))}
				</div>
			))}
		</div>
	);
}
