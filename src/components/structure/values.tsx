"use client";
// Everything the design stands on: where it comes from and what to confirm.
import * as React from "react";
import { RotateCcw } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Callout } from "@/components/ui/callout";
import { Checkbox } from "@/components/ui/checkbox";
import { InputWithUnit } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import type { Draft } from "@/hooks/structure-live";
import type { Design, Item, NumberKey, Settings } from "@/lib/structure/types";
import { LivePanel } from "./change";

type Opt = { value: string; label: string }[];
const grades: Opt = [20, 25, 30, 35, 40, 45, 50].map((g) => ({ value: String(g), label: `M${g}` }));
const GROUPS: { title: string; words: string; keys: string[] }[] = [
  { title: "Soil and foundation", words: "The one thing no app can know. Take these from the soil report.", keys: ["sbc", "soil", "foundation_depth", "raft"] },
  { title: "Earthquake and wind", words: "From the place of the project.", keys: ["zone", "importance", "ductile", "response", "wind_speed", "terrain"] },
  { title: "Concrete and steel", words: "From the materials in the requirements.", keys: ["fck_footing", "fck_column", "fck_beam", "fy", "cover"] },
  { title: "Loads", words: "Weights beyond the structure itself.", keys: ["floor_finish", "roof_finish", "roof_live", "sunken", "tank_litres"] },
  { title: "Sizes to start from", words: "Members grow from here until every check passes.", keys: ["max_span", "beam_width", "column_width", "slab"] },
];
const UNIT: Record<string, string> = { sbc: "kN/m²", foundation_depth: "m", wind_speed: "m/s", cover: "mm", floor_finish: "kN/m²", roof_finish: "kN/m²", roof_live: "kN/m²", sunken: "mm", tank_litres: "litres", max_span: "m", beam_width: "mm", column_width: "mm", slab: "mm" };
const PICK: Record<string, Opt> = {
  soil: [{ value: "1", label: "Rock or hard" }, { value: "2", label: "Medium" }, { value: "3", label: "Soft" }],
  zone: [{ value: "2", label: "Zone II" }, { value: "3", label: "Zone III" }, { value: "4", label: "Zone IV" }, { value: "5", label: "Zone V" }],
  importance: [{ value: "1", label: "1.0, homes and most buildings" }, { value: "1.2", label: "1.2, more than 200 people" }, { value: "1.5", label: "1.5, hospitals and schools" }],
  terrain: [{ value: "1", label: "1, open sea or plain" }, { value: "2", label: "2, open with few obstacles" }, { value: "3", label: "3, town or suburb" }, { value: "4", label: "4, city with tall buildings" }],
  fck_footing: grades,
  fck_column: grades,
  fck_beam: grades,
  fy: [{ value: "415", label: "Fe 415" }, { value: "500", label: "Fe 500D" }, { value: "550", label: "Fe 550D" }],
  ductile: [{ value: "1", label: "Ductile frame (SMRF)" }, { value: "0", label: "Ordinary frame (OMRF)" }],
};
const SOURCE = { engineer: { label: "Set here", variant: "primary" }, project: { label: "Project", variant: "neutral" }, code: { label: "Code", variant: "neutral" } } as const;

export function Values({ d, settings, change, may, busy, onKeep, onConfirm }: { d: Design; settings: Settings; change: Draft; may: boolean; busy: boolean; onKeep: (note: string) => void; onConfirm: (key: string, on: boolean) => void }) {
  const draft = change.draft ?? settings;
  const setDraft = (next: (s: Settings) => Settings) => change.change(next(draft), "value");
  const items = new Map(d.basis.items.map((i) => [i.key, i]));
  const open = d.basis.items.filter((i) => i.confirm && !settings.confirmed.includes(i.key)).length;
  const put = (k: NumberKey, v: number | null) => setDraft((q) => ({ ...q, [k]: v }));
  const live = Object.entries(d.basis.live);

  const control = (i: Item) => {
    const k = i.key as NumberKey;
    if (k === ("response" as string)) return <span className="text-sm">{i.text}</span>;
    const own = (draft as Record<string, unknown>)[i.key];
    if (i.key === "ductile") return <Select aria-label={i.label} disabled={!may} value={own == null ? String(i.value) : own ? "1" : "0"} onChange={(v) => setDraft((q) => ({ ...q, ductile: v === "1" }))} options={PICK.ductile} />;
    const set = own as number | null | undefined;
    const list = PICK[i.key];
    if (list) return <Select aria-label={i.label} disabled={!may} value={String(set ?? i.value)} onChange={(v) => put(k, Number(v))} options={list.some((o) => o.value === String(set ?? i.value)) ? list : [...list, { value: String(set ?? i.value), label: i.text }]} />;
    return <NumberBox label={i.label} unit={UNIT[i.key] ?? ""} value={set ?? null} used={i.value} disabled={!may} onChange={(v) => put(k, v)} />;
  };

  return (
    <div className="space-y-5 pb-20">
      {open > 0 && <Callout tone="warning" title={`${open} value${open > 1 ? "s" : ""} to confirm for this site`}>Tick each one after checking it against the soil report, the maps or the client’s wishes. The design cannot be approved before.</Callout>}
      <div className="grid gap-5 xl:grid-cols-2">
        {GROUPS.map((g) => (
          <section key={g.title} className="rounded-xl border bg-card">
            <header className="border-b px-4 py-3">
              <h2 className="font-semibold">{g.title}</h2>
              <p className="text-[13px] text-muted-foreground">{g.words}</p>
            </header>
            <ul className="divide-y">
              {g.keys.map((k) => {
                if (k === "raft")
                  return (
                    <li key={k} className="grid gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_200px]">
                      <div><p className="text-sm font-medium">Kind of foundation</p><p className="text-xs text-muted-foreground">Now {d.footings.some((f) => f.kind === "raft") ? "a raft" : d.footings.some((f) => f.kind === "combined") ? "footings, some shared by two or more columns" : "a footing under every column"}. IS 456 cl. 34, IS 2950</p></div>
                      <Select aria-label="Kind of foundation" disabled={!may} value={draft.raft == null ? "auto" : draft.raft ? "raft" : "pads"} onChange={(v) => setDraft((q) => ({ ...q, raft: v === "auto" ? null : v === "raft" }))} options={[{ value: "auto", label: "The app chooses" }, { value: "pads", label: "Footings" }, { value: "raft", label: "Raft" }]} />
                    </li>
                  );
                const i = items.get(k);
                if (!i) return null;
                const own = (draft as Record<string, unknown>)[k] != null;
                const src = own ? SOURCE.engineer : SOURCE[i.source === "engineer" ? "project" : i.source];
                return (
                  <li key={k} className="grid gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_200px]">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2 text-sm font-medium">{i.label} <Badge variant={src.variant}>{src.label}</Badge>
                        {own && may && <button className="inline-flex items-center gap-1 text-xs font-normal text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring" onClick={() => setDraft((q) => ({ ...q, [k]: null }))}><RotateCcw className="size-3" /> Undo</button>}
                      </p>
                      <p className="text-xs text-muted-foreground">{i.clause}</p>
                    </div>
                    <div>{control(i)}</div>
                    {i.confirm && (
                      <label className="flex items-start gap-2.5 text-[13px] leading-snug sm:col-span-2">
                        <Checkbox className="mt-0.5" disabled={!may} checked={settings.confirmed.includes(k)} onCheckedChange={(v) => onConfirm(k, v === true)} />
                        <span><span className="font-medium">Checked for this site.</span> <span className="text-muted-foreground">{i.confirm}</span></span>
                      </label>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
        <section className="rounded-xl border bg-card">
          <header className="border-b px-4 py-3">
            <h2 className="font-semibold">Live load of the rooms</h2>
            <p className="text-[13px] text-muted-foreground">People, furniture and stored goods. IS 875-2 Table 1.</p>
          </header>
          <ul className="divide-y">
            {live.map(([k, v]) => (
              <li key={k} className="grid grid-cols-[minmax(0,1fr)_150px] items-center gap-4 px-4 py-2">
                <span className="text-sm">{k.replace(/_/g, " ").replace(/^./, (x) => x.toUpperCase())}</span>
                <NumberBox label={`Live load, ${k}`} unit="kN/m²" value={draft.live[k] ?? null} used={v} disabled={!may} onChange={(n) => setDraft((q) => {
                  const next = { ...q.live };
                  if (n === null) delete next[k];
                  else next[k] = n;
                  return { ...q, live: next };
                })} />
              </li>
            ))}
          </ul>
        </section>
      </div>
      {may && change.draft && (
        <div className="sticky bottom-4 z-10 ml-auto max-w-md overflow-hidden rounded-xl border bg-popover shadow-xl">
          <LivePanel before={d} saved={settings} draft={change} busy={busy} onKeep={onKeep} />
        </div>
      )}
    </div>
  );
}

/** Empty means: what the app takes by itself, shown as a hint. */
function NumberBox({ label, unit, value, used, disabled, onChange }: { label: string; unit: string; value: number | null; used: number; disabled: boolean; onChange: (v: number | null) => void }) {
  const [text, setText] = React.useState(value === null ? "" : String(value));
  const [seen, setSeen] = React.useState(value);
  if (seen !== value) {
    setSeen(value);
    if (value === null ? text !== "" : Number(text) !== value) setText(value === null ? "" : String(value));
  }
  return <InputWithUnit unit={unit} aria-label={label} inputMode="decimal" disabled={disabled} value={text} placeholder={String(Math.round(used * 1000) / 1000)} onChange={(e) => {
    const t = e.target.value.replace(",", ".");
    if (!/^\d*\.?\d*$/.test(t)) return;
    setText(t);
    onChange(t === "" || t === "." ? null : Number(t));
  }} />;
}
