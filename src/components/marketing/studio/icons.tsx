// Plain line signs for the networks, in the style of the other icons.
type P = { className?: string; "aria-label"?: string };
const box = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const sign = (p: P) => ({ ...box, ...p, role: p["aria-label"] ? "img" : undefined, "aria-hidden": p["aria-label"] ? undefined : true });
export const Facebook = (p: P) => <svg {...sign(p)}><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" /></svg>;
export const Instagram = (p: P) => <svg {...sign(p)}><rect x="2" y="2" width="20" height="20" rx="5" /><circle cx="12" cy="12" r="4" /><path d="M17.5 6.5h.01" /></svg>;
export const Youtube = (p: P) => <svg {...sign(p)}><rect x="2" y="5" width="20" height="14" rx="4" /><path d="m10 9 5 3-5 3z" /></svg>;
