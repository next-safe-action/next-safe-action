import { notFound } from "next/navigation";
import { OG_COLORS, OgBrand, OgLine, oneLine, renderOgImage } from "@/lib/og";
import { source, getPageImage } from "@/lib/source";

/** The image has the logos of sponsors, so it is made again as often as `fetchSponsors` reads them. */
export const revalidate = 3600;

const RAIL_X = 72;
const COLUMN_X = 122;
const DOT_Y = 292;

/** A page of the docs, next to the line that goes down the landing page. */
export async function GET(_req: Request, props: { params: Promise<{ slug: string[] }> }) {
	const { slug } = await props.params;
	const page = source.getPage(slug.slice(0, -1));
	if (!page) notFound();

	const { title, description } = page.data;
	return renderOgImage(
		<>
			<OgLine
				drawn={[
					[RAIL_X, 0],
					[RAIL_X, DOT_Y],
				]}
				waiting={[
					[RAIL_X, DOT_Y],
					[RAIL_X, 630],
				]}
			/>
			<OgBrand x={COLUMN_X} y={60} />
			<div
				style={{
					display: "flex",
					flexDirection: "column",
					position: "absolute",
					left: COLUMN_X,
					top: DOT_Y - 46,
					width: 1006,
				}}
			>
				<div
					style={{
						marginLeft: -4,
						// Keeps the longest titles on one line.
						fontSize: title.length > 22 ? 72 : 88,
						fontWeight: 500,
						lineHeight: "92px",
						letterSpacing: "-0.05em",
					}}
				>
					{oneLine(title)}
				</div>
				<div
					style={{
						marginTop: 22,
						width: 940,
						fontSize: 33,
						lineHeight: 1.42,
						color: OG_COLORS.soft,
					}}
				>
					{description}
				</div>
			</div>
			<div
				style={{
					position: "absolute",
					left: COLUMN_X,
					bottom: 56,
					fontFamily: "Geist Mono",
					fontSize: 22,
					color: OG_COLORS.faint,
				}}
			>
				{`next-safe-action.dev${page.url}`}
			</div>
		</>
	);
}

export function generateStaticParams() {
	return source.getPages().map((page) => ({
		slug: getPageImage(page).segments,
	}));
}
