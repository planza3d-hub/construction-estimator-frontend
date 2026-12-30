"use client";
// A room design as a list of choices, for changing it by hand.
import * as React from "react";
import { Plus, Trash2 } from "lucide-react";
import type { DesignItem, KitchenDesign, RoomDesign, StorageDesign } from "@/lib/types";
import { COUNTER_MATERIALS, DESIGN_ITEMS, CEILING_STYLES, CEILING_WOOD, FLOOR_MATERIALS, FURNITURE_MATERIALS, KITCHEN_OPTIONS, SHUTTER_MATERIALS, SPLASH_MATERIALS, STORAGE_MATERIALS, STORAGE_OPTIONS, WALL_MATERIALS, type RoomGroup } from "@/lib/design/room-design";

export type Change = (patch: Partial<RoomDesign>) => void;

// ---------------------------------------------------------------- small controls

export function Choice({ label, value, options, onChange }: { label: string; value: string; options: Record<string, string>; onChange: (v: string) => void }) {
  // a plain select also opens in full screen
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.currentTarget.value)} className="h-7 min-w-0 flex-1 rounded-md border bg-card px-1.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {Object.entries(options).map(([k, v]) => (
        <option key={k} value={k}>
          {v}
        </option>
      ))}
    </select>
  );
}

export function Colour({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  // the picker reports every step of a drag; the room is rebuilt when it rests
  const [now, setNow] = React.useState(value);
  const [from, setFrom] = React.useState(value);
  if (from !== value) {
    setFrom(value);
    setNow(value);
  }
  const timer = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  React.useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <label className="relative size-7 shrink-0 cursor-pointer overflow-hidden rounded-md border shadow-xs focus-within:ring-2 focus-within:ring-ring" style={{ background: now }} title={label}>
      <input
        type="color"
        aria-label={label}
        value={now}
        onChange={(e) => {
          const v = e.currentTarget.value;
          setNow(v);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => onChange(v), 250);
        }}
        className="absolute inset-0 cursor-pointer opacity-0"
      />
    </label>
  );
}

function Tick({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-1.5">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.currentTarget.checked)} className="accent-[var(--primary)]" />
      {label}
    </label>
  );
}

export function Row({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <p className="text-[11px] font-medium text-muted-foreground">{title}</p>
      <div className="flex flex-wrap items-center gap-1.5">{children}</div>
    </div>
  );
}

// ---------------------------------------------------------------- the design as a list

/** Everything about a fitted kitchen that can be chosen. */
function KitchenList({ k, change }: { k: KitchenDesign; change: (k: KitchenDesign) => void }) {
  const set = (patch: Partial<KitchenDesign>) => change({ ...k, ...patch });
  const finish = (key: "lower_finish" | "upper_finish" | "loft_finish" | "tall_finish" | "counter" | "splash", title: string, materials: Record<string, string>) => {
    const now = k[key] ?? k.upper_finish;
    return (
      <Row title={title}>
        <Choice label={title} value={now.material} options={materials} onChange={(material) => set({ [key]: { ...now, material } })} />
        <Colour label={`${title} colour`} value={now.color} onChange={(color) => set({ [key]: { ...now, color } })} />
      </Row>
    );
  };
  const option = <K extends "layout" | "front" | "handle" | "upper" | "hood" | "appliance">(key: K, label: string) => (
    <Choice label={label} value={k[key]} options={KITCHEN_OPTIONS[key]} onChange={(v) => set({ [key]: v } as Partial<KitchenDesign>)} />
  );
  return (
    <>
      <Row title="Kitchen shape">
        {option("layout", "Kitchen shape")}
        <div className="flex w-full gap-4">
          <Tick label="Island" on={k.island} onChange={(island) => set({ island })} />
          <Tick label="Tall oven unit" on={k.tall} onChange={(tall) => set({ tall })} />
        </div>
      </Row>
      {finish("lower_finish", "Base cabinets", SHUTTER_MATERIALS)}
      <Row title="Above the worktop">
        {option("upper", "Above the worktop")}
        {k.upper !== "none" && (
          <div className="flex w-full gap-4">
            {k.upper !== "shelves" && <Tick label="Up to the ceiling" on={k.to_ceiling} onChange={(to_ceiling) => set({ to_ceiling })} />}
            <Tick label="Light strips" on={k.glow} onChange={(glow) => set({ glow })} />
          </div>
        )}
      </Row>
      {k.upper !== "none" && finish("upper_finish", k.upper === "shelves" ? "Shelves" : "Wall cabinets", SHUTTER_MATERIALS)}
      {k.to_ceiling && !["none", "shelves"].includes(k.upper) && finish("loft_finish", "Loft cabinets", SHUTTER_MATERIALS)}
      {k.tall && finish("tall_finish", "Tall unit", SHUTTER_MATERIALS)}
      {finish("counter", "Worktop", COUNTER_MATERIALS)}
      {finish("splash", "Wall above the worktop", SPLASH_MATERIALS)}
      <Row title="Shutters and handles">
        {option("front", "Shutters")}
        {option("handle", "Handles")}
        <Colour label="Metal of handles, tap and lamps" value={k.metal} onChange={(metal) => set({ metal })} />
      </Row>
      <Row title="Chimney and appliances">
        {option("hood", "Chimney")}
        {option("appliance", "Appliances")}
      </Row>
    </>
  );
}

export function DesignList({ design, group, change }: { design: RoomDesign; group: RoomGroup; change: Change }) {
  const { feature, ceiling, light, curtain } = design;
  const item = (i: number, patch: Partial<DesignItem> | null) => change({ furniture: design.furniture.flatMap((f, k) => (k !== i ? [f] : patch ? [{ ...f, ...patch }] : [])) });
  const missing = Object.entries(DESIGN_ITEMS).filter(([id, x]) => x.rooms.includes(group) && !design.furniture.some((f) => f.item === id || ["sofa", "bed-"].some((k) => id.startsWith(k) && f.item.startsWith(k))));
  return (
    <div className="space-y-3">
      {design.kitchen && group === "kitchen" && <KitchenList k={design.kitchen} change={(kitchen) => change({ kitchen })} />}
      <Row title="Walls">
        <Choice label="Wall finish" value={design.wall.material} options={WALL_MATERIALS} onChange={(material) => change({ wall: { ...design.wall, material } })} />
        <Colour label="Wall colour" value={design.wall.color} onChange={(color) => change({ wall: { ...design.wall, color } })} />
      </Row>
      {(group === "living" || group === "bedroom") && <Row title="Feature wall">
        <Choice label="Feature wall place" value={feature.place} options={group === "living" ? { none: "None", tv: "Behind the TV", sofa: "Behind the sofa" } : group === "bedroom" ? { none: "None", bed: "Behind the bed" } : { none: "None" }} onChange={(v) => change({ feature: { ...feature, place: v as typeof feature.place } })} />
        {feature.place !== "none" && (
          <>
            <Choice label="Feature wall style" value={feature.style} options={{ plain: "Plain", panels: "Panels", fluted: "Fluted", moulding: "Mouldings", mural: "Palm mural, framed", arch: "Niche, rounded top" }} onChange={(v) => change({ feature: { ...feature, style: v as typeof feature.style } })} />
            <div className="flex w-full gap-1.5">
              <Choice label="Feature wall material" value={feature.material} options={WALL_MATERIALS} onChange={(material) => change({ feature: { ...feature, material } })} />
              <Colour label="Feature wall colour" value={feature.color} onChange={(color) => change({ feature: { ...feature, color } })} />
            </div>
            {feature.style !== "arch" && <div className="flex w-full gap-1.5">
              <Choice
                label="Centre slab"
                value={feature.centre?.material ?? "none"}
                options={{ none: "No centre slab", ...Object.fromEntries(Object.entries(WALL_MATERIALS).map(([k, v]) => [k, `Centre: ${v}`])) }}
                onChange={(m) => change({ feature: { ...feature, centre: m === "none" ? null : { material: m, color: feature.centre?.color ?? "#e6e2db" } } })}
              />
              {feature.centre && <Colour label="Centre slab colour" value={feature.centre.color} onChange={(color) => change({ feature: { ...feature, centre: { ...feature.centre!, color } } })} />}
            </div>}
            {((feature.centre && feature.style !== "arch") || feature.style === "mural") && <Tick label={feature.style === "mural" ? "Hidden light in the frame" : "Hidden light beside the slab"} on={feature.glow} onChange={(glow) => change({ feature: { ...feature, glow } })} />}
          </>
        )}
      </Row>}
      <Row title="Floor">
        <Choice
          label="Floor"
          value={design.floor?.material ?? "keep"}
          options={{ keep: "As in the requirements", ...FLOOR_MATERIALS }}
          onChange={(m) => change({ floor: m === "keep" ? null : { material: m, color: design.floor?.color ?? "#d9cdbb" } })}
        />
        {design.floor && <Colour label="Floor colour" value={design.floor.color} onChange={(color) => change({ floor: { ...design.floor!, color } })} />}
      </Row>
      <Row title="Ceiling and light">
        <Choice label="Ceiling" value={ceiling.style} options={CEILING_STYLES} onChange={(v) => change({ ceiling: { ...ceiling, style: v as typeof ceiling.style } })} />
        {(ceiling.style === "slats" || ceiling.style === "beams") && (
          <>
            <Choice label="Wood" value={(ceiling.finish ?? CEILING_WOOD).material} options={{ walnut: "Walnut", oak: "Oak", teak: "Teak" }} onChange={(material) => change({ ceiling: { ...ceiling, finish: { ...(ceiling.finish ?? CEILING_WOOD), material } } })} />
            <Colour label="Wood colour" value={(ceiling.finish ?? CEILING_WOOD).color} onChange={(color) => change({ ceiling: { ...ceiling, finish: { ...(ceiling.finish ?? CEILING_WOOD), color } } })} />
          </>
        )}
        <Colour label="Ceiling colour" value={ceiling.color} onChange={(color) => change({ ceiling: { ...ceiling, color } })} />
        <div className="flex w-full gap-1.5">
          <Choice label="Light colour" value={light.tone} options={{ warm: "Warm light", neutral: "Neutral light", cool: "Cool light" }} onChange={(v) => change({ light: { ...light, tone: v as typeof light.tone } })} />
          <Choice label="Brightness" value={light.level ?? "normal"} options={{ dim: "Dim", normal: "Normal", bright: "Bright" }} onChange={(v) => change({ light: { ...light, level: v as typeof light.level } })} />
          <Choice label="Lamp" value={light.fixture} options={{ none: "No hanging lamp", pendant: "Pendant", chandelier: "Chandelier", globes: "Glass globes" }} onChange={(v) => change({ light: { ...light, fixture: v as typeof light.fixture } })} />
        </div>
        <div className="flex w-full gap-4">
          {ceiling.style !== "plain" && <Tick label="Hidden light" on={ceiling.glow} onChange={(glow) => change({ ceiling: { ...ceiling, glow } })} />}
          <Tick label="Spotlights" on={ceiling.spots} onChange={(spots) => change({ ceiling: { ...ceiling, spots } })} />
        </div>
      </Row>
      <Row title="Curtains">
        <Choice label="Curtains" value={curtain.style} options={{ none: "None", sheer: "Sheer", drapes: "Drapes", layered: "Sheer and drapes", blinds: "Blinds", slats: "Wooden slats" }} onChange={(v) => change({ curtain: { ...curtain, style: v as typeof curtain.style } })} />
        <Colour label="Curtain colour" value={curtain.color} onChange={(color) => change({ curtain: { ...curtain, color } })} />
      </Row>
      {(group === "living" || group === "bedroom") && (
        <Row title="Wall storage">
          {(design.storage ?? []).map((s, i) => {
            const set = (patch: Partial<StorageDesign> | null) => change({ storage: design.storage!.flatMap((x, k) => (k !== i ? [x] : patch ? [{ ...x, ...patch }] : [])) });
            const { tv, sofa, bed, wall } = STORAGE_OPTIONS.place;
            return (
              <div key={i} className="w-full space-y-1.5 rounded-lg border p-1.5">
                <div className="flex items-center gap-1.5">
                  <Choice label="Storage place" value={s.place} options={group === "living" ? { tv, sofa, wall } : { bed, wall }} onChange={(v) => set({ place: v as StorageDesign["place"] })} />
                  {s.place !== "wall" && <Choice label="Storage side" value={s.side} options={STORAGE_OPTIONS.side} onChange={(v) => set({ side: v as StorageDesign["side"] })} />}
                  <button type="button" aria-label="Remove wall storage" onClick={() => set(null)} className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground">
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
                <div className="flex gap-1.5">
                  <Choice label="Storage kind" value={s.style} options={STORAGE_OPTIONS.style} onChange={(v) => set({ style: v as StorageDesign["style"] })} />
                  <Choice label="Storage size" value={s.size} options={STORAGE_OPTIONS.size} onChange={(v) => set({ size: v as StorageDesign["size"] })} />
                </div>
                <div className="flex gap-1.5">
                  <Choice label="Storage material" value={s.material} options={STORAGE_MATERIALS} onChange={(material) => set({ material })} />
                  <Colour label="Storage colour" value={s.color} onChange={(color) => set({ color })} />
                  <Colour label="Doors or back colour" value={s.second ?? s.color} onChange={(second) => set({ second })} />
                </div>
                <Tick label="Light strips" on={s.glow} onChange={(glow) => set({ glow })} />
              </div>
            );
          })}
          {(design.storage?.length ?? 0) < 6 && (
            <button
              type="button"
              className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground"
              onClick={() => change({ storage: [...(design.storage ?? []), { place: group === "living" ? "tv" : "bed", side: design.storage?.length ? "right" : "left", style: "open", size: "small", material: "walnut", color: "#7b5438", glow: true }] })}
            >
              <Plus className="size-3.5" /> Add wall storage
            </button>
          )}
        </Row>
      )}
      {(design.custom ?? []).length > 0 && (
        <Row title="Made to your wish">
          {design.custom!.map((c, i) => (
            <span key={i} className="flex w-full items-center justify-between rounded-lg border px-2 py-1">
              {c.name}
              <button type="button" aria-label={`Remove ${c.name}`} onClick={() => change({ custom: design.custom!.filter((_, k) => k !== i) })} className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground">
                <Trash2 className="size-3.5" />
              </button>
            </span>
          ))}
        </Row>
      )}
      <Row title={group === "kitchen" ? "Plant and wall art" : "Furniture"}>
        {design.furniture.map((f, i) => {
          const info = DESIGN_ITEMS[f.item];
          if (!info) return null;
          return (
            <div key={f.item} className="w-full rounded-lg border p-1.5">
              <div className="mb-1 flex items-center justify-between">
                <span className="font-medium">{info.name}</span>
                <span className="flex items-center gap-1">
                  {info.max > 1 && <Choice label={`Number of ${info.name}`} value={String(f.count)} options={Object.fromEntries(Array.from({ length: info.max }, (_, k) => [String(k + 1), `× ${k + 1}`]))} onChange={(v) => item(i, { count: Number(v) })} />}
                  <button type="button" aria-label={`Remove ${info.name}`} onClick={() => item(i, null)} className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground">
                    <Trash2 className="size-3.5" />
                  </button>
                </span>
              </div>
              <div className="flex gap-1.5">
                {f.item.startsWith("sofa") && (
                  <Choice label="Sofa size" value={f.item} options={{ "sofa-2": "2 seater", "sofa-3": "3 seater", "sofa-l": "L-shape" }} onChange={(v) => item(i, { item: v })} />
                )}
                {f.item.startsWith("bed-") && <Choice label="Bed size" value={f.item} options={{ "bed-king": "King", "bed-queen": "Queen", "bed-single": "Single" }} onChange={(v) => item(i, { item: v })} />}
                {Object.keys(info.styles).length > 1 && <Choice label={`${info.name} style`} value={f.style} options={info.styles} onChange={(style) => item(i, { style })} />}
                {info.materials.length > 1 && <Choice label={`${info.name} material`} value={f.material} options={Object.fromEntries(info.materials.map((m) => [m, FURNITURE_MATERIALS[m]]))} onChange={(material) => item(i, { material })} />}
                <Colour label={`${info.name} colour`} value={f.color} onChange={(color) => item(i, { color })} />
                {info.second && <Colour label={`${info.name}: ${info.second.toLowerCase()} colour`} value={f.second ?? "#efece6"} onChange={(second) => item(i, { second })} />}
              </div>
            </div>
          );
        })}
        {missing.length > 0 && (
          <label className="flex w-full items-center gap-1.5 text-muted-foreground">
            <Plus className="size-3.5" />
            <Choice
              label={group === "kitchen" ? "Add a plant or picture" : "Add furniture"}
              value=""
              options={{ "": group === "kitchen" ? "Add…" : "Add furniture…", ...Object.fromEntries(missing.map(([id, x]) => [id, x.name])) }}
              onChange={(id) => {
                const x = DESIGN_ITEMS[id];
                if (x) change({ furniture: [...design.furniture, { item: id, count: 1, style: Object.keys(x.styles)[0], material: x.materials[0], color: "#c9bca8" }] });
              }}
            />
          </label>
        )}
        {group !== "kitchen" && (
          <span className="flex items-center gap-1.5">
            <Colour label="Cushion colour" value={design.accent || "#a5673f"} onChange={(accent) => change({ accent })} /> Cushions
          </span>
        )}
      </Row>
    </div>
  );
}
