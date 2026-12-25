import { Boxes, FileSpreadsheet, MapPinned, PencilRuler } from "lucide-react";

const PROPS = [
  { icon: PencilRuler, title: "Plan-based take-off", body: "Import DXF or trace drawings. Walls, openings and rooms become measured quantities." },
  { icon: Boxes, title: "Every material, counted", body: "Cement bags, steel MT, bricks, sand in your state's unit — consolidated across work heads." },
  { icon: MapPinned, title: "Location-aware", body: "Seismic zone, wind, coastal exposure and local masonry practice applied automatically." },
  { icon: FileSpreadsheet, title: "Audit-ready BOQ", body: "Each line shows its formula, inputs and IS references. Export to Excel in one click." },
];

/** Decorative right panel: blueprint grid + an abstract floor plan drawing. */
export function BlueprintPanel() {
  return (
    <div className="relative hidden overflow-hidden bg-[oklch(0.25_0.09_268)] text-white lg:flex lg:flex-col lg:justify-between">
      <div className="blueprint-grid absolute inset-0" aria-hidden />
      <div
        className="absolute -right-40 -top-40 size-[520px] rounded-full bg-[oklch(0.55_0.2_274)] opacity-40 blur-3xl"
        aria-hidden
      />
      <svg
        viewBox="0 0 400 300"
        className="absolute right-[-40px] top-8 w-[500px] opacity-80"
        fill="none"
        stroke="currentColor"
        aria-hidden
      >
        <g className="text-white/70" strokeWidth="5" strokeLinejoin="miter">
          <path d="M40 40 H360 V260 H40 Z" />
        </g>
        <g className="text-white/45" strokeWidth="3">
          <path d="M200 40 V150 M40 150 H150 M250 150 H360 M200 190 V260 M120 150 V260" />
        </g>
        <g className="text-white/40" strokeWidth="1.2">
          <path d="M150 150 A40 40 0 0 1 190 110" strokeDasharray="3 3" />
          <path d="M150 150 L190 150" />
          <path d="M290 37 H330 M290 43 H330" />
          <path d="M37 80 V120 M43 80 V120" />
        </g>
        <g className="text-white/25" strokeWidth="0.75">
          <path d="M40 20 H360 M40 15 V25 M360 15 V25" />
          <path d="M380 40 V260 M375 40 H385 M375 260 H385" />
        </g>
        <g fill="currentColor" stroke="none" className="text-white/60" fontSize="9" fontFamily="ui-monospace, monospace">
          <text x="185" y="14">12.00 m</text>
          <text x="100" y="100">Living 24.6 m²</text>
          <text x="255" y="100">Bed 1 13.2 m²</text>
          <text x="140" y="230">Kitchen</text>
          <text x="270" y="230">Bed 2 12.0 m²</text>
        </g>
        <g fill="currentColor" className="text-white">
          {[
            [40, 40],
            [200, 40],
            [360, 40],
            [40, 150],
            [360, 150],
            [40, 260],
            [200, 260],
            [360, 260],
          ].map(([x, y]) => (
            <rect key={`${x}-${y}`} x={x - 5} y={y - 5} width="10" height="10" />
          ))}
        </g>
      </svg>
      <div className="relative p-12 pt-16">
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-white/60">Quantity · Material · Cost</p>
      </div>
      <div className="relative space-y-8 p-12">
        <h2 className="max-w-md text-3xl font-semibold leading-tight tracking-tight">
          From floor plan to purchase list, in minutes — not days.
        </h2>
        <ul className="grid max-w-xl gap-5 sm:grid-cols-2">
          {PROPS.map((p) => (
            <li key={p.title} className="rounded-xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm">
              <p.icon className="size-5 text-white/80" />
              <p className="mt-3 text-sm font-medium">{p.title}</p>
              <p className="mt-1 text-xs leading-relaxed text-white/65">{p.body}</p>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
