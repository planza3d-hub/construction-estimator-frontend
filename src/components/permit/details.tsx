"use client";
import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { SIDES, type Facts, type Limit, type Person, type Setup } from "@/lib/permit/types";
import type { ChangeSetup } from "@/hooks/permit";
import { Length, Panel, Words } from "./bits";
import { Source } from "./checks";

type P = { f: Facts; s: Setup; may: boolean; change: ChangeSetup };

export function Details({ f, s, may, change }: P) {
  const id = (k: string, label: string, o: { hint?: string; wide?: boolean; placeholder?: string } = {}) => (
    <Field key={k} label={label} hint={o.hint} htmlFor={`id-${k}`} className={o.wide ? "sm:col-span-2" : undefined}>
      <Words id={`id-${k}`} maxLength={400} placeholder={o.placeholder} value={s.ids[k]} onChange={(v) => change((q) => ({ ids: { ...q.ids, [k]: v } }))} />
    </Field>
  );
  return (
    <fieldset disabled={!may} className="grid min-w-0 grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-2">
      <div className="space-y-4">
        <Panel title="The property" text="Exactly as in the deed. These numbers go into the title block and all forms.">
          <div className="grid gap-3 sm:grid-cols-2">
            {id("plot_no", "Plot or site number")}
            {id("survey_no", "Survey number")}
            {id("khata_no", "Khata, patta or property number")}
            {id("block", "Block")}
            {id("layout", "Layout, scheme or colony")}
            {id("ward", "Ward")}
            {id("village", "Village")}
            {id("taluk", "Taluk or tehsil")}
            {id("district", "District")}
            {id("deed_no", "Number and date of the deed")}
            {id("address", "Address of the plot", { wide: true })}
            {id("authority", "Office the application goes to", { wide: true, placeholder: f.place.office })}
            {id("title", "Title of the drawings", { wide: true, hint: "Leave it empty to have it written from the figures above" })}
          </div>
        </Panel>
        <Who title="Owner" text="Everyone named in the deed signs." p={s.owner} set={(owner) => change({ owner })} />
        <Who title="Architect or engineer" text={`Signs the drawings. In ${f.place.name}: ${f.place.signs}.`} p={s.architect} set={(architect) => change({ architect })} role />
        <Who title="Structural engineer" text="Signs the structural safety certificate." p={s.engineer} set={(engineer) => change({ engineer })} licence />
      </div>
      <div className="space-y-4">
        <Panel title="The building">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Use"><Select aria-label="Use of the building" value={s.usage} onChange={(v) => change({ usage: v })} allowNone noneLabel="From the requirements" options={[{ value: "single", label: "One house" }, { value: "flats", label: "Flats" }, { value: "mixed", label: "Homes and shops" }, { value: "commercial", label: "Shop or office" }]} /></Field>
            <Field label="Number of homes" hint={`The plans show ${f.totals.units}`}><Length label="Number of homes" unit="" digits={0} value={s.units} onChange={(v) => change({ units: v === null ? null : Math.round(v) })} /></Field>
            <Field label="Room over the stairs"><Select aria-label="Room over the stairs" value={s.mumty === null ? null : s.mumty ? "yes" : "no"} onChange={(v) => change({ mumty: v === null ? null : v === "yes" })} allowNone noneLabel="When the stairs reach the roof" options={[{ value: "yes", label: "Yes" }, { value: "no", label: "No" }]} /></Field>
            <Field label="Its height" hint={f.heights.mumty ? undefined : "Not drawn now"}><Length label="Height of the room over the stairs" unit="m" value={s.mumty_height ?? f.heights.mumty} onChange={(v) => change({ mumty_height: v })} /></Field>
          </div>
        </Panel>
        <Panel title="Water and waste">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Water comes from"><Select aria-label="Water comes from" value={s.water || null} onChange={(v) => change({ water: v ?? "" })} placeholder="Choose" options={[{ value: "mains", label: "Public supply" }, { value: "borewell", label: "Borewell" }, { value: "both", label: "Both" }]} /></Field>
            <Field label="Waste water goes to"><Select aria-label="Waste water goes to" value={s.drain || null} onChange={(v) => change({ drain: v ?? "" })} placeholder="Choose" options={[{ value: "sewer", label: "Public sewer" }, { value: "septic", label: "Septic tank and soak pit" }]} /></Field>
            <Field label="Rainwater pit"><Length label="Rainwater pit" unit="litres" digits={0} value={s.rwh_litres} onChange={(v) => change({ rwh_litres: v })} /></Field>
            <Field label="Tank on the roof"><Length label="Tank on the roof" unit="litres" digits={0} value={s.tank_litres} onChange={(v) => change({ tank_litres: v })} /></Field>
            {id("sewer_distance", "Distance to the public sewer", { hint: "In metres" })}
            {id("site_water", "Water for the building work", { placeholder: "Tanker, borewell…" })}
            <label className="flex items-center gap-2.5 text-sm sm:col-span-2"><Checkbox checked={s.solar === true} onCheckedChange={(v) => change({ solar: v === true })} /> Solar water heater on the roof</label>
          </div>
        </Panel>
        <Limits f={f} s={s} change={change} />
        <Panel title="For form A-2" text="Materials with type and grade.">
          <div className="grid gap-3 sm:grid-cols-2">
            {id("mat_walls", "Walls", { placeholder: "Concrete blocks, 200 mm" })}
            {id("mat_columns", "Columns", { placeholder: "Concrete M25, steel Fe 500D" })}
            {id("mat_foundations", "Foundations")}
            {id("mat_roof", "Roof")}
            {id("mat_floors", "Floors")}
            {id("people", "People who will live there")}
            {id("fee_receipt", "Number of the fee receipt")}
            {id("fee_date", "Date of the receipt")}
          </div>
        </Panel>
        <Panel title="Extra notes on the drawings">
          <div className="space-y-2">
            {s.notes.map((n, k) => (
              <div key={k} className="flex gap-1.5">
                <Words aria-label={`Note ${k + 1}`} maxLength={400} value={n} onChange={(v) => change({ notes: s.notes.map((x, i) => (i === k ? v : x)) })} />
                <Button variant="ghost" size="icon" aria-label={`Remove note ${k + 1}`} onClick={() => change({ notes: s.notes.filter((_, i) => i !== k) })}><Trash2 /></Button>
              </div>
            ))}
            <Button variant="outline" size="sm" disabled={s.notes.length >= 30} onClick={() => change({ notes: [...s.notes, ""] })}><Plus /> Add a note</Button>
          </div>
        </Panel>
      </div>
    </fieldset>
  );
}

function Who({ title, text, p, set, role, licence }: { title: string; text: string; p: Person; set: (p: Person) => void; role?: boolean; licence?: boolean }) {
  const on = (k: keyof Person) => (v: string) => set({ ...p, [k]: v });
  const at = React.useId();
  return (
    <Panel title={title} text={text}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" htmlFor={`${at}n`}><Words id={`${at}n`} maxLength={200} value={p.name} onChange={on("name")} /></Field>
        <Field label="Phone" htmlFor={`${at}p`}><Words id={`${at}p`} type="tel" maxLength={40} value={p.phone} onChange={on("phone")} /></Field>
        {(role || licence) && <Field label="Registration number" htmlFor={`${at}r`}><Words id={`${at}r`} maxLength={80} value={p.number} onChange={on("number")} /></Field>}
        {(role || licence) && <Field label="Licence valid until" htmlFor={`${at}v`}><Input id={`${at}v`} type="date" value={p.valid_until} onChange={(e) => on("valid_until")(e.target.value)} /></Field>}
        {role && <Field label="Signs as"><Select aria-label="Signs as" value={p.role || null} onChange={(v) => on("role")(v ?? "")} placeholder="Choose" options={[{ value: "architect", label: "Architect" }, { value: "engineer", label: "Engineer" }, { value: "supervisor", label: "Licensed supervisor" }]} /></Field>}
        <Field label="Address" htmlFor={`${at}a`} className={role ? undefined : "sm:col-span-2"}><Words id={`${at}a`} maxLength={400} value={p.address} onChange={on("address")} /></Field>
      </div>
    </Panel>
  );
}

function Limits({ f, s, change }: { f: Facts; s: Setup; change: ChangeSetup }) {
  const o = s.own;
  const L = f.limits;
  const set = (by: Partial<Setup["own"]>) => change((q) => ({ own: { ...q.own, ...by } }));
  const row = (label: string, l: Limit, value: number | null, put: (v: number | null) => void, unit: "m" | "%" | "") => (
    <li key={label} className="grid grid-cols-[minmax(0,1fr)_7.5rem] items-center gap-3 py-2.5">
      <div className="min-w-0"><p className="text-sm font-medium">{label}</p><Source from={l.from} />{l.unknown && <p className="text-xs text-warning-soft-foreground">We found no reliable figure for this place.</p>}</div>
      <Length label={label} unit={unit} value={value} placeholder={l.value === null ? "none" : String(Number(l.value.toFixed(2)))} onChange={put} />
    </li>
  );
  return (
    <Panel title="Limits of your office" text="Grey figures are what the app works with. Type over them when the office or your zone says otherwise.">
      <ul className="divide-y">
        {SIDES.map((n, k) => row(`Setback, ${n.toLowerCase()}`, L.setbacks[k], o.setbacks[k], (v) => set({ setbacks: o.setbacks.map((x, i) => (i === k ? v : x)) }), "m"))}
        {row("Floor area ratio", L.far, o.far, (v) => set({ far: v }), "")}
        {row("Ground covered", L.cover, o.cover, (v) => set({ cover: v }), "%")}
        {row("Height", L.height, o.height, (v) => set({ height: v }), "m")}
        {row("Car spaces", L.cars, o.cars, (v) => set({ cars: v === null ? null : Math.round(v) }), "")}
      </ul>
      <Field label="Where your figures come from" htmlFor="own-source" className="mt-3"><Words id="own-source" maxLength={300} placeholder="Zonal regulations, page 41; or a letter of the office" value={o.source} onChange={(v) => set({ source: v })} /></Field>
      <div className="mt-4 space-y-2 border-t pt-4 text-sm">
        <p className="font-medium">Not counted in the floor area ratio</p>
        {([["parking", "Parking"], ["stairs", "Stairs and lift"], ["balconies", "Balconies"]] as const).map(([k, n]) => <label key={k} className="flex items-center gap-2.5"><Checkbox checked={L.free[k]} onCheckedChange={(v) => change((q) => ({ free: { ...q.free, [k]: v === true } }))} /> {n}</label>)}
      </div>
    </Panel>
  );
}
