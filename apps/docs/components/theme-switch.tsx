"use client";

import { useTheme } from "fumadocs-ui/provider/base";
import { useId, useSyncExternalStore } from "react";

const RAY_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];

const subscribe = () => () => {};

/**
 * System, then the theme the system does not use, then the one it does, then system again. The first two clicks always change the page. The last one
 * never does, so all there is to see is the sun and the moon coming together.
 */
function getNextTheme(theme: string | undefined) {
	const system = window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
	if (theme === system) return "system";
	if (theme === "light" || theme === "dark") return system;
	return system === "dark" ? "light" : "dark";
}

/** The theme button of both layouts: light, dark, or the theme of the system, which is the default. */
export function ThemeSwitch({ className }: { className?: string }) {
	const { theme, setTheme } = useTheme();
	const mounted = useSyncExternalStore(
		subscribe,
		() => true,
		() => false
	);
	const current = mounted ? (theme ?? "system") : "system";
	const biteId = useId();

	return (
		<button
			type="button"
			data-theme-toggle=""
			aria-label={`Theme: ${current}`}
			title={`Theme: ${current}`}
			className={`theme-switch-button ${className ?? ""}`}
			// No view transition for the page: the browser drops the clicks during one, and the next theme can be two clicks away.
			onClick={() => setTheme(getNextTheme(theme))}
		>
			{/* The server does not know the saved theme. The new key replaces the elements, so the saved theme shows up without an animation. */}
			<span key={mounted ? "client" : "server"} className="theme-switch" data-theme={current}>
				<span className="theme-switch-thumb" />
				<svg viewBox="0 0 52 26" aria-hidden="true">
					<mask id={biteId} maskUnits="userSpaceOnUse" x="-7" y="-7" width="14" height="14">
						<rect x="-7" y="-7" width="14" height="14" fill="#fff" />
						<circle className="theme-switch-bite" fill="#000" />
					</mask>
					<g className="theme-switch-sun">
						<circle r="2.9" />
						{RAY_ANGLES.map((angle) => (
							<g key={angle} transform={`rotate(${angle})`}>
								<line x1="4.6" x2="5.8" />
							</g>
						))}
					</g>
					<g className="theme-switch-moon">
						<circle r="5.6" mask={`url(#${biteId})`} />
					</g>
				</svg>
			</span>
		</button>
	);
}
