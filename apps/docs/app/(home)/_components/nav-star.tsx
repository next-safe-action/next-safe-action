import { starPath } from "../_lib/geometry";
import { formatNumber } from "../_lib/print";

const STAR = starPath(12, 12.8, 10.6);

export function NavStar({ stars }: { stars: number | null }) {
	return (
		<a className="nav-star order-last ms-3" href="https://github.com/next-safe-action/next-safe-action">
			<svg viewBox="0 0 24 24" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
				<path d={STAR} />
			</svg>
			{stars === null ? (
				<span>Star on GitHub</span>
			) : (
				<>
					<span className="sr-only">Star on GitHub, stars so far:</span>
					<span>{formatNumber(stars)}</span>
					<span className="tooltip" aria-hidden="true">
						Leave a star ⭐
					</span>
				</>
			)}
		</a>
	);
}
