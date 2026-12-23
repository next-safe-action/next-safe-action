/** The breakpoints of `landing.css`, for the few things that scripts have to know about. */
const matches = (query: string) => window.matchMedia(query).matches;

export const isNarrow = () => matches("(max-width: 639px)");
export const isWide = () => matches("(min-width: 1120px)");
/** The growing file is pinned to the screen, and scrolling adds its lines. */
export const isPinned = () => matches("(min-width: 1120px) and (min-height: 700px)");
export const prefersReducedMotion = () => matches("(prefers-reduced-motion: reduce)");
