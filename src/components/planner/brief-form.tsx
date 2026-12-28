"use client";
import * as React from "react";
import { Bike, Car, CarFront, Check, ChevronDown, ExternalLink, Minus, Plus, RotateCcw, Sparkles, X } from "lucide-react";
import { useLocations } from "@/hooks/queries";
import { cn } from "@/lib/utils";
import { m2ToSqft, sqftToM2 } from "@/lib/format";
import { DIR_WORD } from "@/lib/compass";
import { FacingDial } from "@/components/common/compass";
import { Combobox } from "@/components/ui/combobox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { areaText, type Auto, AUTO, FT, homeSizes, fromUnit, PLOTS, groundFor, sideDir, SIDES, sidesForArea, short, toUnit, type Brief, type Limits, type Dining, type Parking, type Setbacks, type Unit, type Usual } from "@/lib/planner";

/** A figure that may be half typed: the form hears only about good ones. */
function Figure({ id, value, onChange, unit, label, min = 0, className, tight }: { id?: string; value: number | null; onChange: (v: number) => void; unit: string; label: string; min?: number; className?: string; tight?: boolean }) {
  const [typed, setTyped] = React.useState<string | null>(null);
  const bad = typed !== null && !(Number(typed) > min || (min === 0 && typed !== "" && Number(typed) === 0));
  return (
    <span className={cn("relative block", className)}>
      <Input
        id={id}
        inputMode="decimal"
        aria-label={label}
        aria-invalid={bad || undefined}
        className={cn("tabular", tight ? "px-2 text-center" : "pr-9")}
        value={typed ?? (value === null ? "" : String(value))}
        onFocus={(e) => e.currentTarget.select()}
        onChange={(e) => {
          const t = e.currentTarget.value.replace(",", ".").replace(/[^\d.]/g, "");
          setTyped(t);
          const v = Number(t);
          if (t !== "" && Number.isFinite(v) && (v > min || (min === 0 && v === 0))) onChange(v);
        }}
        onBlur={() => setTyped(null)}
      />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">{unit}</span>
    </span>
  );
}

function Stepper({ label, hint, value, min, max, onChange }: { label: string; hint?: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const btn = "flex size-9 items-center justify-center rounded-full border bg-card transition hover:bg-accent disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <div className="min-w-0">
        <p className="text-sm font-medium">{label}</p>
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      </div>
      <div className="flex shrink-0 items-center gap-1" role="group" aria-label={label}>
        <button type="button" className={btn} disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`Fewer: ${label}`}>
          <Minus className="size-4" />
        </button>
        <span className="tabular w-8 text-center text-base font-semibold" aria-live="polite">
          {value}
        </span>
        <button type="button" className={btn} disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`More: ${label}`}>
          <Plus className="size-4" />
        </button>
      </div>
    </div>
  );
}

export function Pick({ on, onClick, children, className, title }: { on: boolean; onClick: () => void; children: React.ReactNode; className?: string; title?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      title={title}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:size-4",
        on ? "border-foreground bg-primary-soft text-primary-soft-foreground dark:border-brand" : "bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground",
        className,
      )}
    >
      {children}
    </button>
  );
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section id={`planner-step-${n}`} className="scroll-mt-12 border-b px-5 py-5 last:border-b-0">
      <h2 className="mb-3 flex items-center gap-2.5 text-[15px] font-semibold">
        <span className="flex size-6 items-center justify-center rounded-full bg-foreground text-xs font-bold text-background">{n}</span>
        {title}
      </h2>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

const PARKING: { value: Parking; label: string; icon: React.ReactNode }[] = [
  { value: "none", label: "None", icon: <X /> },
  { value: "bikes", label: "Bikes", icon: <Bike /> },
  { value: "car", label: "1 car", icon: <Car /> },
  { value: "two_cars", label: "2 cars", icon: <CarFront /> },
];

type Flag = "pooja" | "utility" | "study" | "store" | "family" | "sitout" | "lift" | "roof_stairs" | "site_works";
const EXTRAS: { key: Flag; label: string; title: string; upper?: boolean }[] = [
  { key: "pooja", label: "Pooja room", title: "A small room or corner for prayer" },
  { key: "utility", label: "Utility", title: "Washing and drying beside the kitchen" },
  { key: "study", label: "Study", title: "A room to work or read" },
  { key: "store", label: "Store", title: "A store room" },
  { key: "family", label: "Family lounge", title: "A second sitting room upstairs", upper: true },
  { key: "sitout", label: "Sit-out", title: "A covered veranda at the entrance" },
  { key: "lift", label: "Lift", title: "Room for a home lift beside the stairs", upper: true },
  { key: "roof_stairs", label: "Stairs to the roof", title: "The stairs go on to the terrace" },
  { key: "site_works", label: "Gate & wall", title: "Compound wall, gates and driveway on the drawing" },
];

export function BriefForm({
  brief,
  own,
  setbacks: ruled,
  set,
  unit,
  setUnit,
  usual,
  limits,
  words,
  setWords,
  wordsReady,
  vastuNote,
}: {
  brief: Brief;
  /** Set by the client; the others follow the plot and the wanted area. */
  own: Auto[];
  setbacks?: Setbacks;
  set: (change: Partial<Brief>, own?: Auto[]) => void;
  unit: Unit;
  setUnit: (u: Unit) => void;
  usual?: Usual;
  limits: Limits;
  words: string;
  setWords: (w: string) => void;
  wordsReady: boolean;
  vastuNote?: string;
}) {
  const locations = useLocations();
  const states = locations.data?.states ?? [];
  const cities = states.find((s) => s.code === brief.state_code)?.cities ?? [];
  const [byArea, setByArea] = React.useState(false);
  const [openSpace, setOpenSpace] = React.useState(false);
  const plotArea = brief.plot_width * brief.plot_depth;
  const asFeet: [number, number] = [toUnit(brief.plot_width, "ft"), toUnit(brief.plot_depth, "ft")];
  const setbacks = ruled;
  const ground = setbacks ? groundFor(brief, setbacks) : null;
  const fits = ground !== null ? Math.min(ground, limits.ground ?? Infinity) * brief.floors : null;
  // the area rule stops the home before the ground does
  const lawful = fits !== null && limits.total !== null && limits.total < fits;
  const home = setbacks ? homeSizes(brief, setbacks, limits) : null;
  // a value the client sets stays, whatever changes later
  const choose = (change: Partial<Brief>) => set(change, AUTO.filter((k) => own.includes(k) || k in change));
  const ownRooms = own.some((k) => k !== "built_up");
  const areaUnit = unit === "ft" ? "sq ft" : "m²";
  const areaFig = (m2: number) => Math.round(unit === "ft" ? m2ToSqft(m2) : m2);
  const fromArea = (v: number) => (unit === "ft" ? sqftToM2(v) : v);
  const id = React.useId();

  return (
    <div>
      <nav className="sticky top-0 z-10 hidden grid-cols-4 border-b bg-card/95 text-xs font-medium backdrop-blur lg:grid" aria-label="Steps">
        {["Site", "House", "Vastu", "Extras"].map((t, i) => (
          <button
            key={t}
            type="button"
            onClick={() => document.getElementById(`planner-step-${i + 1}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}
            className="flex h-10 items-center justify-center gap-1.5 text-muted-foreground transition hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          >
            <span className="tabular font-bold text-foreground">{i + 1}</span> {t}
          </button>
        ))}
      </nav>
      <Step n={1} title="Your site">
        <div className="flex items-center justify-between gap-2">
          <Segmented value={byArea ? "area" : "sides"} onChange={(v) => setByArea(v === "area")} aria-label="How do you know the size?" options={[{ value: "sides", label: "Width × depth" }, { value: "area", label: "Only the area" }]} />
          <Segmented value={unit} onChange={setUnit} aria-label="Unit" options={[{ value: "ft", label: "feet" }, { value: "m", label: "metres" }]} />
        </div>
        {byArea ? (
          <Field
            label="Area of the plot"
            htmlFor={`${id}-area`}
            hint={`Drawn as ${toUnit(brief.plot_width, unit)} × ${toUnit(brief.plot_depth, unit)} ${unit}. Change to “Width × depth” if you know the sides.`}
          >
            <Figure
              id={`${id}-area`}
              label="Area of the plot"
              unit={areaUnit}
              min={1}
              value={areaFig(plotArea)}
              onChange={(v) => {
                const [w, d] = sidesForArea(m2ToSqft(fromArea(v)));
                set({ plot_width: w * FT, plot_depth: d * FT, setbacks: null });
              }}
            />
          </Field>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Usual plot sizes in feet">
              {PLOTS.map(([w, d]) => (
                <Pick key={`${w}x${d}`} on={asFeet[0] === w && asFeet[1] === d} onClick={() => set({ plot_width: w * FT, plot_depth: d * FT, setbacks: null })} className="tabular px-1">
                  {w} × {d}
                </Pick>
              ))}
            </div>
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-2">
              <Field label="Along the road" htmlFor={`${id}-w`}>
                <Figure id={`${id}-w`} label="Width along the road" unit={unit} min={1} value={toUnit(brief.plot_width, unit)} onChange={(v) => set({ plot_width: fromUnit(v, unit), setbacks: null })} />
              </Field>
              <span className="pb-2 text-muted-foreground">×</span>
              <Field label="Depth" htmlFor={`${id}-d`}>
                <Figure id={`${id}-d`} label="Depth" unit={unit} min={1} value={toUnit(brief.plot_depth, unit)} onChange={(v) => set({ plot_depth: fromUnit(v, unit), setbacks: null })} />
              </Field>
            </div>
            <p className="-mt-2 text-xs text-muted-foreground">
              Plot area <b className="font-semibold text-foreground">{areaText(plotArea, unit)}</b>
            </p>
          </>
        )}

        <div className="grid grid-cols-2 gap-2">
          <Field label="State" htmlFor={`${id}-state`}>
            <Combobox
              id={`${id}-state`}
              value={brief.state_code || null}
              onChange={(v) => set({ state_code: v, city: "", far: null, cover: null })}
              items={states.map((s) => ({ value: s.code, label: s.name }))}
              placeholder="Choose"
              searchPlaceholder="Search states…"
            />
          </Field>
          <Field label="City" htmlFor={`${id}-city`}>
            <Combobox
              id={`${id}-city`}
              value={brief.city || null}
              onChange={(v) => set({ city: v, far: null, cover: null })}
              items={cities.map((c) => ({ value: c.name, label: c.name, hint: c.district }))}
              placeholder="Choose"
              searchPlaceholder="Search cities…"
              allowCustom
              disabled={!brief.state_code}
            />
          </Field>
        </div>

        <div className="-mx-2 rounded-xl border bg-muted/40 p-3" role="group" aria-label="Setbacks">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-semibold">Setbacks</p>
            {brief.setbacks && (
              <button type="button" onClick={() => set({ setbacks: null })} className="inline-flex items-center gap-1 text-xs font-medium text-foreground underline-offset-2 hover:underline">
                <RotateCcw className="size-3" /> Usual figures
              </button>
            )}
          </div>
          <p className="mb-2.5 text-xs text-muted-foreground">Open space to leave on each side, in {unit === "ft" ? "feet" : "metres"}. {brief.setbacks ? "Your own figures." : "Usual figures are filled in; change them if yours differ."}</p>
          {setbacks ? (
            <div className="grid grid-cols-4 gap-1.5">
              {SIDES.map((s) => (
                <div key={s}>
                  <label htmlFor={`${id}-sb-${s}`} className="mb-1 block text-center text-xs leading-tight">
                    <span className="block font-medium capitalize">{s}</span>
                    <span className="block text-[11px] text-muted-foreground">{DIR_WORD[sideDir(brief.facing, s)].toLowerCase()}</span>
                  </label>
                  <Figure tight id={`${id}-sb-${s}`} label={`Open space, ${s}`} unit="" value={toUnit(setbacks[s], unit)} onChange={(v) => set({ setbacks: { ...setbacks, [s]: fromUnit(v, unit) } })} />
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">Looking up the usual open space…</p>
          )}

          {ground !== null && setbacks && (
            <div className="mt-3 rounded-lg border bg-card p-3" aria-live="polite">
              <dl className="tabular space-y-1 text-[13px]">
                <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Plot</dt><dd>{areaText(plotArea, unit)}</dd></div>
                <div className="flex justify-between gap-2"><dt className="text-muted-foreground">Setbacks</dt><dd>− {areaText(plotArea - ground, unit)}</dd></div>
                <div className="flex items-baseline justify-between gap-2 border-t pt-1.5 font-semibold"><dt>Left to build on</dt><dd className="text-base">{areaText(ground, unit)}</dd></div>
              </dl>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#b9d49a]" aria-hidden>
                <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${(ground / plotArea) * 100}%` }} />
              </div>
              <p className={cn("mt-2 text-xs", ground > 0 ? "text-muted-foreground" : "font-medium text-danger")}>
                {ground > 0
                  ? `${short(brief.plot_width - setbacks.left - setbacks.right, unit)} × ${short(brief.plot_depth - setbacks.front - setbacks.back, unit)} ${unit} on the ground, ${Math.round((ground / plotArea) * 100)}% of the plot.`
                  : "These setbacks leave no room for a house. Make them smaller."}
              </p>
            </div>
          )}

          {usual && (
            <div className="mt-2">
              <button type="button" onClick={() => setOpenSpace(!openSpace)} aria-expanded={openSpace} className="inline-flex items-center gap-1 rounded text-xs font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                Where do the usual figures come from? <ChevronDown className={cn("size-3.5 transition", openSpace && "rotate-180")} />
              </button>
              {openSpace && (
                <p className="mt-1.5 text-xs text-muted-foreground">
                  For {usual.place}: {usual.source}.{" "}
                  <a href={usual.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-medium text-foreground underline underline-offset-2">
                    Source <ExternalLink className="size-3" />
                  </a>{" "}
                  Choose the city above for local figures. Rules change; please confirm with the local building office.
                </p>
              )}
            </div>
          )}
        </div>

        <div className="-mx-2 rounded-xl border bg-muted/40 p-3" role="group" aria-label="Area limit">
          <div className="flex items-start justify-between gap-2">
            <p className="text-sm font-semibold">Area limit (FAR / FSI)</p>
            {(brief.far !== null || brief.cover !== null) && (
              <button type="button" onClick={() => set({ far: null, cover: null })} className="inline-flex items-center gap-1 text-xs font-medium text-foreground underline-offset-2 hover:underline">
                <RotateCcw className="size-3" /> Usual figures
              </button>
            )}
          </div>
          <p className="mb-2.5 text-xs text-muted-foreground">
            {brief.far !== null || brief.cover !== null
              ? "Your own figures. The plans keep to them."
              : !usual
                ? "Looking up the limit…"
                : !usual.limit
                  ? `We hold no figure for ${brief.city || "this place"}. If your building office gave you one, type it in and the plans keep to it.`
                  : usual.limit.far === null
                    ? `${usual.limit.place} sets no FAR for houses: the setbacks and the height decide.`
                    : `Filled in for ${usual.limit.place}. The plans keep to it.`}
          </p>
          <div className="grid grid-cols-3 items-end gap-1.5">
            <Field label="Road width" htmlFor={`${id}-road`}>
              <Figure id={`${id}-road`} label="Width of the road in front" unit={unit} min={1} value={brief.road_width === null ? null : toUnit(brief.road_width, unit)} onChange={(v) => set({ road_width: fromUnit(v, unit) })} />
            </Field>
            <Field label="FAR" htmlFor={`${id}-far`}>
              <Figure tight id={`${id}-far`} label="Floor area ratio" unit="" min={0.09} value={limits.far} onChange={(v) => set({ far: v })} />
            </Field>
            <Field label="Coverage" htmlFor={`${id}-cover`}>
              <Figure id={`${id}-cover`} label="Largest ground coverage" unit="%" min={4} value={limits.cover} onChange={(v) => set({ cover: Math.min(100, v) })} />
            </Field>
          </div>
          {limits.total !== null && (
            <p className="tabular mt-2.5 text-[13px]" aria-live="polite">
              {limits.far} × {areaText(plotArea, unit)} = <b className="font-semibold">{areaText(limits.total, unit)}</b> on all floors
              <span className="text-muted-foreground">, plus covered parking{usual?.limit?.stairs_free ? " and stairs" : ""}.</span>
            </p>
          )}
          {usual?.limit?.road_assumed && brief.far === null && <p className="mt-1 text-xs text-muted-foreground">The road width counts here. Until you give it, a {unit === "ft" ? "30 ft" : "9 m"} road is assumed.</p>}
          {usual?.limit && brief.far === null && (
            <p className="mt-1.5 text-xs text-muted-foreground">
              {usual.limit.source}.{" "}
              <a href={usual.limit.link} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-medium text-foreground underline underline-offset-2">
                Source <ExternalLink className="size-3" />
              </a>{" "}
              Please confirm with the building office.
            </p>
          )}
        </div>

        <div className="-mx-2 rounded-xl border bg-muted/40 p-3" role="group" aria-label="Size of the home">
          <p className="text-sm font-semibold">How big should the home be?</p>
          <p className="mb-2.5 text-xs text-muted-foreground">Built-up area of all floors together. The plans are made for it.</p>
          <div>
            <p className="mb-1.5 text-[13px] font-medium">Floors</p>
            <div className="grid grid-cols-4 gap-1.5">
              {[1, 2, 3, 4].map((n) => (
                <Pick key={n} on={brief.floors === n} onClick={() => set({ floors: n, ...(n === 1 ? { home_per_floor: false, lift: false, family: false } : {}) })}>
                  {n === 1 ? "Ground" : `G + ${n - 1}`}
                </Pick>
              ))}
            </div>
            {brief.floors > 1 && (
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                <Pick on={!brief.home_per_floor} onClick={() => set({ home_per_floor: false })}>One family home</Pick>
                <Pick on={brief.home_per_floor} onClick={() => set({ home_per_floor: true })} title="A complete home on every floor, for example to rent out">A home per floor</Pick>
              </div>
            )}
          </div>
          <div className={cn("mt-3 grid gap-1.5", home?.sizes.length === 3 ? "grid-cols-3" : "grid-cols-2")}>
            {(ground ?? 0) > 0 && home?.sizes.map((z) => (
              <Pick key={z.label} on={brief.built_up !== null && Math.abs(brief.built_up - z.area) < 0.5} onClick={() => (z.label === "Comfortable" ? set({}, own.filter((k) => k !== "built_up")) : choose({ built_up: z.area }))} className="flex-col gap-0 px-1 py-2">
                <span className="text-xs">{z.label}</span>
                <span className="tabular text-sm font-semibold text-foreground">{areaFig(z.area).toLocaleString("en-IN")}</span>
              </Pick>
            ))}
          </div>
          <Field label="Or your own figure" htmlFor={`${id}-built`} className="mt-3">
            <Figure id={`${id}-built`} label="Built-up area of all floors" unit={areaUnit} min={1} value={areaFig(brief.built_up ?? 0)} onChange={(v) => choose({ built_up: fromArea(v) })} />
          </Field>
          {lawful && brief.built_up !== null && limits.total !== null && brief.built_up > limits.total * 1.15 ? (
            <p className="mt-2 text-xs font-medium text-warning-soft-foreground">The area limit allows {areaText(limits.total, unit)} on this plot, plus covered parking. The plans will stay within it.</p>
          ) : fits !== null && fits > 0 && brief.built_up !== null && (
            <p className={cn("mt-2 text-xs", brief.built_up > fits * 1.01 ? "font-medium text-warning-soft-foreground" : "text-muted-foreground")}>
              {brief.built_up > fits * 1.01
                ? `Inside the setbacks up to ${areaText(fits, unit)} fits with ${brief.floors === 1 ? "one floor" : `${brief.floors} floors`}. ${brief.floors < 4 ? "Add a floor for more." : ""}`
                : `${brief.floors > 1 ? `About ${areaText(brief.built_up / brief.floors, unit)} on each floor, ` : ""}${Math.round((brief.built_up / brief.floors / plotArea) * 100)}% of the plot covered. ${lawful ? `The area limit allows up to ${areaText(limits.total!, unit)}.` : `The setbacks allow up to ${areaText(fits, unit)}${brief.floors === 1 ? "" : ` with ${brief.floors} floors`}.`}`}
            </p>
          )}
        </div>

        <div>
          <p className="text-[13px] font-medium">The plot faces</p>
          <p className="mb-3 text-xs text-muted-foreground">The side where the road and the gate are.</p>
          <FacingDial value={brief.facing} onChange={(facing) => set({ facing })} />
        </div>
      </Step>

      <Step n={2} title="Your house">
        <p className="-mt-1 text-xs text-muted-foreground">
          {ownRooms ? "Your own choice of rooms." : brief.built_up !== null ? `Filled in for a home of ${areaText(brief.built_up, unit)}. Change what you like.` : "Change what you like."}
          {ownRooms && (
            <button type="button" onClick={() => set({}, own.filter((k) => k === "built_up"))} className="ml-1.5 inline-flex items-center gap-1 font-medium text-foreground underline-offset-2 hover:underline">
              <RotateCcw className="size-3" /> Suggest rooms for this size
            </button>
          )}
        </p>
        <div className="divide-y rounded-xl border px-3">
          <Stepper
            label="Bedrooms"
            hint={brief.home_per_floor ? "in every home" : undefined}
            value={brief.bedrooms}
            min={1}
            max={8}
            onChange={(v) => choose({ bedrooms: v })}
          />
          <Stepper label="Bathrooms" hint="attached ones included" value={brief.bathrooms} min={1} max={10} onChange={(v) => choose({ bathrooms: v })} />
          <Stepper label="Balconies" value={brief.balconies} min={0} max={6} onChange={(v) => choose({ balconies: v })} />
        </div>
        {brief.floors > 1 && !brief.home_per_floor && (
          <Pick on={brief.ground_bedroom} onClick={() => set({ ground_bedroom: !brief.ground_bedroom })} className="w-full justify-start text-left">
            <Tick on={brief.ground_bedroom} /> One bedroom downstairs, for parents or guests
          </Pick>
        )}
        <div>
          <p className="mb-2 text-[13px] font-medium">Parking</p>
          <div className="grid grid-cols-4 gap-1.5">
            {PARKING.map((p) => (
              <Pick key={p.value} on={brief.parking === p.value} onClick={() => choose({ parking: p.value })} className="flex-col gap-1 px-1 py-2 text-xs">
                {p.icon}
                {p.label}
              </Pick>
            ))}
          </div>
        </div>
      </Step>

      <Step n={3} title="Vastu">
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Plan by vastu?">
          {[
            { on: true, title: "Yes, by vastu", text: "Door, kitchen, pooja and bedrooms in their directions" },
            { on: false, title: "Not needed", text: "Best use of space, light and garden" },
          ].map((o) => (
            <button
              key={o.title}
              type="button"
              role="radio"
              aria-checked={brief.vastu === o.on}
              onClick={() => set({ vastu: o.on })}
              className={cn(
                "rounded-xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                brief.vastu === o.on ? "border-foreground bg-primary-soft text-primary-soft-foreground dark:border-brand" : "bg-card hover:border-foreground/30",
              )}
            >
              <span className="block text-sm font-semibold">{o.title}</span>
              <span className={cn("mt-0.5 block text-xs", brief.vastu !== o.on && "text-muted-foreground")}>{o.text}</span>
            </button>
          ))}
        </div>
        {brief.vastu && vastuNote && <p className="text-xs text-muted-foreground">{vastuNote}</p>}
      </Step>

      <Step n={4} title="Anything else?">
        <div className="flex flex-wrap gap-1.5">
          {EXTRAS.filter((x) => !x.upper || brief.floors > 1).map((x) => (
            <Pick key={x.key} on={brief[x.key]} title={x.title} onClick={() => choose({ [x.key]: !brief[x.key] })}>
              <Tick on={brief[x.key]} /> {x.label}
            </Pick>
          ))}
        </div>
        <Field label="Dining">
          <Segmented<Dining>
            value={brief.dining}
            onChange={(dining) => set({ dining })}
            aria-label="Dining"
            className="w-full [&>button]:flex-1 [&>button]:justify-center"
            options={[{ value: "auto", label: "Best fit" }, { value: "separate", label: "Own room" }, { value: "with_living", label: "With living" }]}
          />
        </Field>
        {wordsReady && (
          <Field label={<span className="inline-flex items-center gap-1.5"><Sparkles className="size-3.5" /> In your own words</span>} optional htmlFor={`${id}-words`}>
            <textarea
              id={`${id}-words`}
              value={words}
              maxLength={1500}
              rows={3}
              onChange={(e) => setWords(e.currentTarget.value)}
              placeholder="For example: big kitchen at the back, parents sleep downstairs, no lift"
              className="w-full resize-y rounded-lg border border-input bg-card px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/20"
            />
          </Field>
        )}
      </Step>
    </div>
  );
}

function Tick({ on }: { on: boolean }) {
  return (
    <span className={cn("flex size-4 shrink-0 items-center justify-center rounded border", on ? "border-foreground bg-foreground text-background dark:border-brand dark:bg-brand dark:text-brand-foreground" : "border-input")}>
      {on && <Check className="!size-3" strokeWidth={3} />}
    </span>
  );
}
