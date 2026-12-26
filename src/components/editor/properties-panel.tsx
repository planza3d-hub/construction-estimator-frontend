"use client";
import * as React from "react";
import { ArrowLeftRight, Copy, Lock, LockOpen, RotateCcw, RotateCw, Trash2 } from "lucide-react";
import type { Annotation, Column, FloorPlan, Opening, OpeningKind, Option, PlacedObject, Room, Wall, WallKind } from "@/lib/types";
import { OPENING_KINDS, WALL_KINDS } from "@/lib/types";
import { mToMm, mmToM, polygonArea, polygonPerimeter, roundMm, wallLength, clampOpeningPosition, type ElementRef } from "@/lib/geometry";
import { formatIndian, m2ToSqft } from "@/lib/format";
import { humanize } from "@/lib/utils";
import { useIntakeOptions, optionList } from "@/hooks/queries";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, InputWithUnit } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { catalogItem, CATEGORIES, clampSize, sizeLimits } from "@/lib/design/catalog";
import { ItemThumb } from "@/lib/design/render2d";
import { feetInches, formatLength } from "@/lib/design/units";
import { recipes, type Recipe } from "./editor-reducer";
import { FacingPanel, zoneOf } from "./facing";
import { DEFAULT_THICKNESS, type ToolId, type WallDefaults } from "./tools";

const kindOptions = <T extends string>(values: readonly T[]): Option[] => values.map((v) => ({ value: v, label: humanize(v) }));

// ---------------------------------------------------------------- inputs

/**
 * Number input that commits on blur / Enter. Uncontrolled and re-keyed by the
 * parent when the external value changes, so typing doesn't spam history.
 */
function NumberInput({
  id,
  value,
  unit,
  onCommit,
  min,
  step = "any",
  allowEmpty,
  placeholder,
}: {
  id: string;
  value: number | null;
  unit: string;
  onCommit: (v: number | null) => void;
  min?: number;
  step?: string | number;
  allowEmpty?: boolean;
  placeholder?: string;
}) {
  const commit = (raw: string) => {
    if (raw.trim() === "") {
      if (allowEmpty) onCommit(null);
      return;
    }
    const n = Number(raw);
    if (!Number.isFinite(n) || (min !== undefined && n < min)) return;
    if (n !== value) onCommit(n);
  };
  return (
    <InputWithUnit
      key={`${id}:${value ?? ""}`}
      id={id}
      unit={unit}
      type="number"
      inputMode="decimal"
      step={step}
      min={min}
      placeholder={placeholder}
      defaultValue={value ?? ""}
      onBlur={(e) => commit(e.currentTarget.value)}
      onKeyDown={(e) => {
        if (e.key === "Enter") commit(e.currentTarget.value);
      }}
    />
  );
}

function TextInput({ id, value, onCommit, autoFocus, placeholder }: { id: string; value: string; onCommit: (v: string) => void; autoFocus?: boolean; placeholder?: string }) {
  return (
    <Input
      key={`${id}:${value}`}
      id={id}
      defaultValue={value}
      autoFocus={autoFocus}
      placeholder={placeholder}
      onFocus={(e) => autoFocus && e.currentTarget.select()}
      onBlur={(e) => e.currentTarget.value !== value && onCommit(e.currentTarget.value.trim())}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          if (e.currentTarget.value !== value) onCommit(e.currentTarget.value.trim());
          e.currentTarget.blur();
        }
      }}
    />
  );
}

function Section({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="space-y-3 border-b p-4 last:border-b-0">
      <div className="flex items-center justify-between">
        <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{title}</h3>
        {action}
      </div>
      {children}
    </section>
  );
}

function Readout({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-2 text-[13px]">
      <span className="text-muted-foreground">{label}</span>
      <span className="tabular font-medium">{value}</span>
    </div>
  );
}

// ---------------------------------------------------------------- element panels

function WallPanel({ wall, commit, onDelete }: { wall: Wall; commit: (r: Recipe) => void; onDelete: () => void }) {
  const update = (patch: Partial<Wall>) => commit((p) => ({ ...p, walls: p.walls.map((w) => (w.id === wall.id ? { ...w, ...patch } : w)) }));
  const L = wallLength(wall);
  return (
    <Section title="Wall" action={<DeleteButton onClick={onDelete} />}>
      <Field label="Kind" htmlFor="wall-kind">
        <Select id="wall-kind" value={wall.kind} options={kindOptions(WALL_KINDS)} onChange={(v) => v && update({ kind: v as WallKind })} />
      </Field>
      <Field label="Thickness" htmlFor="wall-t">
        <NumberInput id="wall-t" value={mToMm(wall.thickness)} unit="mm" min={50} step={5} onCommit={(v) => v && update({ thickness: mmToM(v) })} />
      </Field>
      <Field label="Height" htmlFor="wall-h" hint="Blank = storey height from requirements">
        <NumberInput id="wall-h" value={wall.height} unit="m" min={0} allowEmpty placeholder="Auto" onCommit={(v) => update({ height: v })} />
      </Field>
      <div className="space-y-1.5 rounded-lg bg-muted/60 p-3">
        <Readout label="Length" value={`${formatIndian(L, 3)} m`} />
        <Readout label="Start" value={`${formatIndian(wall.start.x, 2)}, ${formatIndian(wall.start.y, 2)}`} />
        <Readout label="End" value={`${formatIndian(wall.end.x, 2)}, ${formatIndian(wall.end.y, 2)}`} />
      </div>
    </Section>
  );
}

function OpeningPanel({ opening, wall, commit, onDelete }: { opening: Opening; wall?: Wall; commit: (r: Recipe) => void; onDelete: () => void }) {
  const update = (patch: Partial<Opening>) =>
    commit((p) => ({
      ...p,
      openings: p.openings.map((o) => {
        if (o.id !== opening.id) return o;
        const next = { ...o, ...patch };
        if (wall) next.position = roundMm(clampOpeningPosition(next.position, next.width, wallLength(wall)));
        return next;
      }),
    }));
  return (
    <Section title="Opening" action={<DeleteButton onClick={onDelete} />}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Kind" htmlFor="op-kind" className="col-span-2">
          <Select id="op-kind" value={opening.kind} options={kindOptions(OPENING_KINDS)} onChange={(v) => v && update({ kind: v as OpeningKind })} />
        </Field>
        <Field label="Tag" htmlFor="op-tag" hint="Matches the door/window schedule">
          <TextInput id="op-tag" value={opening.tag ?? ""} onCommit={(v) => update({ tag: v || null })} />
        </Field>
        <Field label="Width" htmlFor="op-w">
          <NumberInput id="op-w" value={mToMm(opening.width)} unit="mm" min={100} step={50} onCommit={(v) => v && update({ width: mmToM(v) })} />
        </Field>
        <Field label="Height" htmlFor="op-h">
          <NumberInput id="op-h" value={opening.height === null ? null : mToMm(opening.height)} unit="mm" min={0} step={50} allowEmpty placeholder="Default" onCommit={(v) => update({ height: v === null ? null : mmToM(v) })} />
        </Field>
        <Field label="Sill" htmlFor="op-s">
          <NumberInput id="op-s" value={opening.sill === null ? null : mToMm(opening.sill)} unit="mm" min={0} step={50} allowEmpty placeholder="Default" onCommit={(v) => update({ sill: v === null ? null : mmToM(v) })} />
        </Field>
        <Field label="Position" htmlFor="op-pos" className="col-span-2" hint="Wall start → opening centre">
          <NumberInput id="op-pos" value={opening.position} unit="m" min={0} step={0.05} onCommit={(v) => v !== null && update({ position: v })} />
        </Field>
      </div>
    </Section>
  );
}

function RoomPanel({ room, lies, commit, onDelete, focusToken, roomKinds }: { room: Room; lies: string | null; commit: (r: Recipe) => void; onDelete: () => void; focusToken: number; roomKinds: Option[] }) {
  const update = (patch: Partial<Room>) => commit((p) => ({ ...p, rooms: p.rooms.map((r) => (r.id === room.id ? { ...r, ...patch } : r)) }));
  const area = polygonArea(room.polygon);
  const kinds = roomKinds.some((k) => k.value === room.kind) || !room.kind ? roomKinds : [...roomKinds, { value: room.kind, label: humanize(room.kind) }];
  return (
    <Section title="Room" action={<DeleteButton onClick={onDelete} />}>
      <Field label="Name" htmlFor="room-name">
        <TextInput key={focusToken} id="room-name" value={room.name} autoFocus={focusToken > 0} onCommit={(v) => update({ name: v })} />
      </Field>
      <Field label="Type" htmlFor="room-kind">
        <Select id="room-kind" value={room.kind || null} options={kinds} onChange={(v) => v && update({ kind: v })} placeholder="Select room type" />
      </Field>
      <div className="space-y-1.5 rounded-lg bg-muted/60 p-3">
        <Readout label="Area" value={`${formatIndian(area, 2)} m²`} />
        <Readout label="" value={`${formatIndian(m2ToSqft(area), 1)} sqft`} />
        <Readout label="Perimeter" value={`${formatIndian(polygonPerimeter(room.polygon), 2)} m`} />
        {lies && <Readout label="Lies in the" value={lies} />}
      </div>
    </Section>
  );
}

function ColumnPanel({ column, commit, onDelete }: { column: Column; commit: (r: Recipe) => void; onDelete: () => void }) {
  const update = (patch: Partial<Column>) => commit((p) => ({ ...p, columns: p.columns.map((c) => (c.id === column.id ? { ...c, ...patch } : c)) }));
  return (
    <Section title="Column" action={<DeleteButton onClick={onDelete} />}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Width (X)" htmlFor="col-w">
          <NumberInput id="col-w" value={mToMm(column.width)} unit="mm" min={100} step={5} onCommit={(v) => v && update({ width: mmToM(v) })} />
        </Field>
        <Field label="Depth (Y)" htmlFor="col-d">
          <NumberInput id="col-d" value={mToMm(column.depth)} unit="mm" min={100} step={5} onCommit={(v) => v && update({ depth: mmToM(v) })} />
        </Field>
        <Field label="Centre X" htmlFor="col-x">
          <NumberInput id="col-x" value={column.center.x} unit="m" step={0.05} onCommit={(v) => v !== null && update({ center: { ...column.center, x: v } })} />
        </Field>
        <Field label="Centre Y" htmlFor="col-y">
          <NumberInput id="col-y" value={column.center.y} unit="m" step={0.05} onCommit={(v) => v !== null && update({ center: { ...column.center, y: v } })} />
        </Field>
      </div>
    </Section>
  );
}


// ---------------------------------------------------------------- design objects

const SWATCHES = ["#b3263a", "#f2f2ef", "#2b2f36", "#9aa3ad", "#1d4ed8", "#0f766e", "#a16207", "#7c8696", "#8a8178", "#9aa7b8", "#a3785a", "#3f3f46"];

function ObjectPanel({
  obj,
  commit,
  onDelete,
  onDuplicate,
}: {
  obj: PlacedObject;
  commit: (r: Recipe) => void;
  onDelete: () => void;
  onDuplicate: () => void;
}) {
  const item = catalogItem(obj.item);
  const update = (patch: Partial<PlacedObject>) => commit(recipes.patchObject(obj.id, patch));
  const [locked, setLocked] = React.useState(false);
  const curH = obj.height ?? item?.h ?? 1;
  /** Set one dimension; with the lock on the others follow proportionally. Always within the item's range. */
  const setDim = (key: "width" | "depth" | "height", v: number) => {
    if (!item) return update({ [key]: roundMm(v) });
    let w = obj.width;
    let d = obj.depth;
    let h = curH;
    const k = v / (key === "width" ? w : key === "depth" ? d : h);
    if (locked && Number.isFinite(k)) {
      w *= k;
      d *= k;
      h *= k;
    } else if (key === "width") w = v;
    else if (key === "depth") d = v;
    else h = v;
    const c = clampSize(item, w, d, h);
    update({ width: c.w, depth: c.d, height: c.h });
  };
  const lim = item ? sizeLimits(item) : null;
  const rng = (i: number) => (lim ? `${formatLength(lim.min[i])} – ${formatLength(lim.max[i])}` : undefined);
  const rotate = (by: number) => update({ rotation: (((obj.rotation + by) % 360) + 360) % 360 });
  const category = CATEGORIES.find((c) => c.id === item?.category)?.name;
  return (
    <>
      <Section title="Item" action={<DeleteButton onClick={onDelete} />}>
        <div className="flex items-center gap-3">
          <div className="flex size-14 shrink-0 items-center justify-center rounded-xl border bg-white">{item && <ItemThumb item={item} size={48} />}</div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{item?.name ?? obj.item}</p>
            <p className="text-xs text-muted-foreground">{category}</p>
          </div>
        </div>
        <Field label="Label" htmlFor="ob-label" hint="Optional, e.g. “Visitor parking”">
          <TextInput id="ob-label" value={obj.label ?? ""} placeholder={item?.name} onCommit={(v) => update({ label: v || null })} />
        </Field>
        <div className="grid grid-cols-4 gap-1.5">
          <Button variant="outline" size="sm" onClick={() => rotate(90)} aria-label="Rotate left 90°" title="Rotate left 90° (R)">
            <RotateCcw />
          </Button>
          <Button variant="outline" size="sm" onClick={() => rotate(-90)} aria-label="Rotate right 90°" title="Rotate right 90°">
            <RotateCw />
          </Button>
          <Button variant={obj.mirrored ? "soft" : "outline"} size="sm" onClick={() => update({ mirrored: !obj.mirrored })} aria-label="Mirror" title="Mirror left–right">
            <ArrowLeftRight />
          </Button>
          <Button variant="outline" size="sm" onClick={onDuplicate} aria-label="Duplicate" title="Duplicate (Ctrl D)">
            <Copy />
          </Button>
        </div>
      </Section>
      <Section
        title="Size & position"
        action={
          <Button
            variant={locked ? "soft" : "ghost"}
            size="icon-sm"
            aria-pressed={locked}
            aria-label="Keep proportions"
            title={locked ? "Proportions locked – all sides scale together" : "Lock proportions (or hold Shift while dragging a corner)"}
            onClick={() => setLocked((v) => !v)}
          >
            {locked ? <Lock /> : <LockOpen />}
          </Button>
        }
      >
        {item?.sizes && item.sizes.length > 0 && (
          <div>
            <p className="mb-1.5 text-xs font-medium text-muted-foreground">Standard sizes</p>
            <div className="flex flex-wrap gap-1.5">
              {item.sizes.map((sz) => {
                const on = Math.abs(sz.w - obj.width) < 0.005 && Math.abs(sz.d - obj.depth) < 0.005 && (sz.h == null || Math.abs(sz.h - curH) < 0.005);
                return (
                  <button
                    key={sz.label}
                    type="button"
                    onClick={() => update({ width: sz.w, depth: sz.d, ...(sz.h ? { height: sz.h } : {}) })}
                    className="rounded-full border px-2.5 py-1 text-xs transition hover:border-primary hover:text-primary data-[on=true]:border-primary data-[on=true]:bg-primary-soft data-[on=true]:text-primary-soft-foreground"
                    data-on={on}
                    title={`${formatLength(sz.w)} × ${formatLength(sz.d)}${sz.h ? ` × ${formatLength(sz.h)}` : ""}`}
                  >
                    {sz.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label={item?.stretch ? "Length" : "Width"} htmlFor="ob-w" hint={`${feetInches(obj.width)} · ${rng(0) ?? ""}`}>
            <NumberInput id="ob-w" value={obj.width} unit="m" min={0.03} step={0.05} onCommit={(v) => v && setDim("width", v)} />
          </Field>
          <Field label="Depth" htmlFor="ob-d" hint={`${feetInches(obj.depth)} · ${rng(1) ?? ""}`}>
            <NumberInput id="ob-d" value={obj.depth} unit="m" min={0.02} step={0.05} onCommit={(v) => v && setDim("depth", v)} />
          </Field>
          <Field label="Height" htmlFor="ob-h" hint={`${feetInches(curH)} · ${rng(2) ?? ""}`}>
            <NumberInput id="ob-h" value={curH} unit="m" min={0.005} step={0.05} onCommit={(v) => v && setDim("height", v)} />
          </Field>
          <Field label="Above floor" htmlFor="ob-e">
            <NumberInput id="ob-e" value={obj.elevation ?? 0} unit="m" min={0} step={0.05} onCommit={(v) => v !== null && update({ elevation: v || null })} />
          </Field>
          <Field label="Rotation" htmlFor="ob-r">
            <NumberInput id="ob-r" value={obj.rotation} unit="°" step={15} onCommit={(v) => v !== null && update({ rotation: ((v % 360) + 360) % 360 })} />
          </Field>
          <div />
          <Field label="X" htmlFor="ob-x">
            <NumberInput id="ob-x" value={obj.x} unit="m" step={0.05} onCommit={(v) => v !== null && update({ x: v })} />
          </Field>
          <Field label="Y" htmlFor="ob-y">
            <NumberInput id="ob-y" value={obj.y} unit="m" step={0.05} onCommit={(v) => v !== null && update({ y: v })} />
          </Field>
        </div>
        <div className="rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
          Footprint <span className="tabular font-medium text-foreground">{formatLength(obj.width)} × {formatLength(obj.depth)}</span> ={" "}
          <span className="tabular font-medium text-foreground">{formatIndian(obj.width * obj.depth, 2)} m²</span> ({formatIndian(m2ToSqft(obj.width * obj.depth), 1)} sq ft)
        </div>
        {item && (obj.width !== item.w || obj.depth !== item.d || (obj.height ?? item.h) !== item.h) && (
          <Button variant="ghost" size="sm" className="w-full" onClick={() => update({ width: item.w, depth: item.d, height: item.h })}>
            Reset to standard size
          </Button>
        )}
      </Section>
      <Section title="Colour">
        <div className="flex flex-wrap gap-1.5">
          {SWATCHES.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Colour ${c}`}
              onClick={() => update({ color: c })}
              className="size-6 rounded-full border shadow-sm ring-offset-2 ring-offset-card transition hover:scale-110 data-[on=true]:ring-2 data-[on=true]:ring-primary"
              data-on={obj.color === c}
              style={{ background: c }}
            />
          ))}
          <label className="relative size-6 cursor-pointer overflow-hidden rounded-full border bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)] shadow-sm" title="Custom colour">
            <input type="color" className="absolute inset-0 cursor-pointer opacity-0" value={obj.color ?? item?.color ?? "#9aa3ad"} onChange={(e) => update({ color: e.currentTarget.value })} aria-label="Custom colour" />
          </label>
        </div>
        <p className="text-xs text-muted-foreground">Used for car bodies, upholstery, tanks and panels in 2D and 3D.</p>
      </Section>
    </>
  );
}

function AnnotationPanel({ an, commit, onDelete, focusToken }: { an: Annotation; commit: (r: Recipe) => void; onDelete: () => void; focusToken: number }) {
  const update = (patch: Partial<Annotation>) => commit(recipes.patchAnnotation(an.id, patch));
  if (an.kind === "dimension" && an.b) {
    const L = Math.hypot(an.b.x - an.a.x, an.b.y - an.a.y);
    return (
      <Section title="Dimension" action={<DeleteButton onClick={onDelete} />}>
        <div className="space-y-1.5 rounded-lg bg-muted/60 p-3">
          <Readout label="Measured" value={`${formatIndian(L, 3)} m`} />
          <Readout label="" value={feetInches(L)} />
        </div>
        <Field label="Offset from points" htmlFor="an-off" hint="Moves the dimension line sideways; negative flips side">
          <NumberInput id="an-off" value={an.offset ?? 0} unit="m" step={0.1} onCommit={(v) => v !== null && update({ offset: v })} />
        </Field>
        <Field label="Text override" htmlFor="an-text" hint={`Blank shows ${formatLength(L)}`}>
          <TextInput id="an-text" value={an.text ?? ""} placeholder={formatLength(L)} onCommit={(v) => update({ text: v || null })} />
        </Field>
      </Section>
    );
  }
  return (
    <Section title="Text note" action={<DeleteButton onClick={onDelete} />}>
      <Field label="Text" htmlFor="an-text">
        <TextInput key={focusToken} id="an-text" value={an.text ?? ""} autoFocus={focusToken > 0} onCommit={(v) => update({ text: v || "Note" })} />
      </Field>
      <Field label="Text height" htmlFor="an-size" hint="Real-world size on the drawing">
        <NumberInput id="an-size" value={an.size ?? 0.3} unit="m" min={0.05} step={0.05} onCommit={(v) => v && update({ size: v })} />
      </Field>
    </Section>
  );
}

function DeleteButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="ghost" size="icon-xs" onClick={onClick} aria-label="Delete element" className="text-muted-foreground hover:text-danger">
      <Trash2 />
    </Button>
  );
}

// ---------------------------------------------------------------- plan + tool panels

function PlanPanel({
  plan,
  commit,
  setNorth,
  onOpacityPreview,
  onOpacityCommit,
}: {
  plan: FloorPlan;
  commit: (r: Recipe) => void;
  setNorth: (north: number | null) => void;
  onOpacityPreview: (v: number) => void;
  onOpacityCommit: (v: number) => void;
}) {
  return (
    <>
      <Section title="Plan">
        <Field label="Name" htmlFor="plan-name">
          <TextInput id="plan-name" value={plan.name} onCommit={(v) => v && commit((p) => ({ ...p, name: v }))} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Applies to" htmlFor="plan-levels" hint="storeys">
            <NumberInput id="plan-levels" value={plan.levels} unit="×" min={1} step={1} onCommit={(v) => v && commit((p) => ({ ...p, levels: Math.max(1, Math.round(v)) }))} />
          </Field>
          <Field label="Staircases" htmlFor="plan-stairs">
            <NumberInput id="plan-stairs" value={plan.staircases} unit="nos" min={0} step={1} onCommit={(v) => v !== null && commit((p) => ({ ...p, staircases: Math.max(0, Math.round(v)) }))} />
          </Field>
        </div>
        <div className="space-y-1.5 rounded-lg bg-muted/60 p-3">
          <Readout label="Walls" value={plan.walls.length} />
          <Readout label="Openings" value={plan.openings.length} />
          <Readout label="Rooms" value={plan.rooms.length} />
          <Readout label="Columns" value={plan.columns.length} />
          {(plan.objects?.length ?? 0) > 0 && <Readout label="Library items" value={plan.objects?.length ?? 0} />}
          {(plan.annotations?.length ?? 0) > 0 && <Readout label="Notes & dimensions" value={plan.annotations?.length ?? 0} />}
          {plan.source?.file_name && <Readout label="Source" value={<span className="truncate">{plan.source.file_name}</span>} />}
        </div>
      </Section>
      <Section title="Facing">
        <FacingPanel north={plan.north} onChange={setNorth} />
      </Section>
      {plan.underlay && (
        <Section title="Underlay">
          <Field label={`Opacity · ${Math.round(plan.underlay.opacity * 100)}%`}>
            <Slider
              key={plan.underlay.opacity}
              defaultValue={[plan.underlay.opacity]}
              min={0}
              max={1}
              step={0.05}
              aria-label="Underlay opacity"
              onValueChange={([v]) => onOpacityPreview(v)}
              onValueCommit={([v]) => onOpacityCommit(v)}
            />
          </Field>
          <Readout label="Scale" value={`${formatIndian(plan.underlay.metres_per_pixel * 1000, 3)} mm/px`} />
          <p className="text-xs text-muted-foreground">Use the Calibrate tool (K) to set the scale from a known dimension.</p>
        </Section>
      )}
    </>
  );
}

function WallToolPanel({ defaults, onChange }: { defaults: WallDefaults; onChange: (d: WallDefaults) => void }) {
  return (
    <Section title="New walls">
      <Field label="Kind" htmlFor="new-wall-kind">
        <Select
          id="new-wall-kind"
          value={defaults.kind}
          options={kindOptions(WALL_KINDS)}
          onChange={(v) => v && onChange({ kind: v as WallKind, thickness: DEFAULT_THICKNESS[v as WallKind] })}
        />
      </Field>
      <Field label="Thickness" htmlFor="new-wall-t">
        <NumberInput id="new-wall-t" value={mToMm(defaults.thickness)} unit="mm" min={50} step={5} onCommit={(v) => v && onChange({ ...defaults, thickness: mmToM(v) })} />
      </Field>
      <p className="text-xs text-muted-foreground">Click to place points. Shift keeps segments orthogonal. Double-click, right-click or Esc to finish.</p>
    </Section>
  );
}

function WindowToolPanel({ kind, onChange }: { kind: OpeningKind; onChange: (k: OpeningKind) => void }) {
  const opts = kindOptions(["window", "ventilator", "sliding_door", "opening"] as const);
  return (
    <Section title="New openings">
      <Field label="Place as" htmlFor="new-op-kind">
        <Select id="new-op-kind" value={kind} options={opts} onChange={(v) => v && onChange(v as OpeningKind)} />
      </Field>
    </Section>
  );
}

// ---------------------------------------------------------------- root

export function PropertiesPanel({
  plan,
  selection,
  tool,
  commit,
  setNorth,
  remove,
  wallDefaults,
  setWallDefaults,
  windowKind,
  setWindowKind,
  roomFocusToken,
  onOpacityPreview,
  onOpacityCommit,
  onDuplicate,
}: {
  plan: FloorPlan;
  selection: ElementRef | null;
  tool: ToolId;
  commit: (r: Recipe) => void;
  setNorth: (north: number | null) => void;
  remove: () => void;
  wallDefaults: WallDefaults;
  setWallDefaults: (d: WallDefaults) => void;
  windowKind: OpeningKind;
  setWindowKind: (k: OpeningKind) => void;
  roomFocusToken: number;
  onOpacityPreview: (v: number) => void;
  onOpacityCommit: (v: number) => void;
  onDuplicate?: () => void;
}) {
  const { data: options } = useIntakeOptions();
  const roomKinds = optionList(options, "room_kind");

  let body: React.ReactNode = null;
  if (selection?.kind === "wall") {
    const w = plan.walls.find((x) => x.id === selection.id);
    if (w) body = <WallPanel wall={w} commit={commit} onDelete={remove} />;
  } else if (selection?.kind === "opening") {
    const o = plan.openings.find((x) => x.id === selection.id);
    if (o) body = <OpeningPanel opening={o} wall={plan.walls.find((w) => w.id === o.wall_id)} commit={commit} onDelete={remove} />;
  } else if (selection?.kind === "room") {
    const r = plan.rooms.find((x) => x.id === selection.id);
    if (r) body = <RoomPanel room={r} lies={zoneOf(plan, r)} commit={commit} onDelete={remove} focusToken={roomFocusToken} roomKinds={roomKinds} />;
  } else if (selection?.kind === "column") {
    const c = plan.columns.find((x) => x.id === selection.id);
    if (c) body = <ColumnPanel column={c} commit={commit} onDelete={remove} />;
  } else if (selection?.kind === "object") {
    const o = plan.objects?.find((x) => x.id === selection.id);
    if (o) body = <ObjectPanel obj={o} commit={commit} onDelete={remove} onDuplicate={() => onDuplicate?.()} />;
  } else if (selection?.kind === "annotation") {
    const a = plan.annotations?.find((x) => x.id === selection.id);
    if (a) body = <AnnotationPanel an={a} commit={commit} onDelete={remove} focusToken={roomFocusToken} />;
  }

  return (
    <div>
      {tool === "wall" && <WallToolPanel defaults={wallDefaults} onChange={setWallDefaults} />}
      {tool === "window" && <WindowToolPanel kind={windowKind} onChange={setWindowKind} />}
      {body ?? <PlanPanel plan={plan} commit={commit} setNorth={setNorth} onOpacityPreview={onOpacityPreview} onOpacityCommit={onOpacityCommit} />}
    </div>
  );
}
