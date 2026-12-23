"use client";

import { SPONSOR_URL } from "@/lib/sponsors";
import { useLanding } from "./landing-provider";

export function BecomeSponsor() {
	const { line } = useLanding();
	const reach = () => line.setSponsoring(true);
	const leave = () => line.setSponsoring(false);

	return (
		<a
			className="btn become"
			data-line="become"
			href={SPONSOR_URL}
			onPointerEnter={reach}
			onPointerLeave={leave}
			onFocus={reach}
			onBlur={leave}
		>
			<svg className="heart" viewBox="0 0 24 24" aria-hidden="true">
				<path d="M12 21s-8.5-5.2-10.4-10.2C.2 6.9 2.7 3 6.5 3c2.3 0 4.2 1.2 5.5 3.2C13.3 4.2 15.2 3 17.5 3c3.8 0 6.3 3.9 4.9 7.8C20.5 15.8 12 21 12 21z" />
			</svg>
			Become a sponsor
		</a>
	);
}
