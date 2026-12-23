"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useLanding } from "./landing-provider";

/** The positioned box of the page, with the line drawn behind the sections. */
export function PageLine({ children }: { children: ReactNode }) {
	const { line } = useLanding();
	const pageRef = useRef<HTMLDivElement>(null);
	const svgRef = useRef<SVGSVGElement>(null);

	useEffect(() => line.mount(pageRef.current!, svgRef.current!), [line]);

	return (
		<div className="page" ref={pageRef}>
			<svg className="request-line" ref={svgRef} aria-hidden="true" />
			{children}
		</div>
	);
}
