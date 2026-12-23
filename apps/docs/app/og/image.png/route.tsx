import { OG_COLORS, OgBrand, OgCode, OgLine, oneLine, renderOgImage } from "@/lib/og";

export const dynamic = "force-static";

const ACTION = `export const updateProfile = authClient
  .inputSchema(z.object({ name: z.string() }))
  .action(async ({ parsedInput, ctx }) => {
    return db.updateUser(ctx.userId, parsedInput);
  });`;

const RESULT = `{
  data: {
    id: "u_1",
    name: "Ada"
  }
}`;

const LEFT = 72;
const SHEET = { left: 262, top: 382, width: 576, height: 192 };
const LINE_Y = SHEET.top + SHEET.height / 2;
const TURN_X = 888;
const DOT_Y = 562;

/** The first screen of the landing page: a request leaves the button, passes the action and comes back typed. */
export function GET() {
	return renderOgImage(
		<>
			<OgLine
				drawn={[
					[LEFT + 60, LINE_Y],
					[TURN_X, LINE_Y],
					[TURN_X, DOT_Y],
				]}
				waiting={[
					[TURN_X, DOT_Y],
					[TURN_X, 630],
				]}
			/>
			<OgBrand x={LEFT} y={60} />
			<div
				style={{
					display: "flex",
					flexDirection: "column",
					position: "absolute",
					left: LEFT - 5,
					top: 142,
					fontSize: 92,
					fontWeight: 500,
					lineHeight: 1,
					letterSpacing: "-0.05em",
				}}
			>
				<span>{oneLine("Type safe, validated")}</span>
				<span>{oneLine("Server Actions for Next.js")}</span>
			</div>
			<div
				style={{
					display: "flex",
					alignItems: "center",
					justifyContent: "center",
					position: "absolute",
					left: LEFT,
					top: LINE_Y - 30,
					width: 122,
					height: 60,
					borderRadius: 30,
					background: OG_COLORS.fg,
					color: OG_COLORS.bg,
					fontSize: 25,
					fontWeight: 500,
				}}
			>
				Send
			</div>
			<div
				style={{
					display: "flex",
					alignItems: "center",
					position: "absolute",
					...SHEET,
					paddingLeft: 28,
					borderRadius: 24,
					background: OG_COLORS.panel,
				}}
			>
				<OgCode fontSize={17} lineHeight={30}>
					{ACTION}
				</OgCode>
			</div>
			<div style={{ display: "flex", position: "absolute", left: TURN_X + 46, top: SHEET.top + 6 }}>
				<OgCode fontSize={19} lineHeight={30}>
					{RESULT}
				</OgCode>
			</div>
		</>
	);
}
