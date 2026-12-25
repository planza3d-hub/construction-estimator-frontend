import {
  Columns3,
  DoorOpen,
  Hand,
  ZoomIn,
  MoveHorizontal,
  Type,
  MousePointer2,
  PenLine,
  RectangleHorizontal,
  Ruler,
  Square,
  Tag,
  type LucideIcon,
} from "lucide-react";
import type { FloorPlan, OpeningKind, Point, WallKind } from "@/lib/types";
import type { ElementRef } from "@/lib/geometry";

export type ToolId = "select" | "pan" | "zoom" | "wall" | "rect" | "door" | "window" | "column" | "room" | "dimension" | "text" | "calibrate" | "place";

export interface ToolDef {
  id: ToolId;
  label: string;
  key: string;
  icon: LucideIcon;
  hint: string;
}

export const TOOLS: ToolDef[] = [
  { id: "select", label: "Select", key: "V", icon: MousePointer2, hint: "Click to select · drag on empty space to box-select (→ inside, ← touching) · Shift+click adds · Ctrl+A all · pan: H tool, Space-drag, middle- or right-drag" },
  { id: "pan", label: "Hand (pan)", key: "H", icon: Hand, hint: "Drag to move the drawing · scroll to zoom · double-click to fit the whole plan · hold Space in any tool to pan" },
  { id: "zoom", label: "Zoom window", key: "Z", icon: ZoomIn, hint: "Drag a box to zoom into it · click to zoom in · Alt+click to zoom out · F fits the plan, Shift+F the selection" },
  { id: "wall", label: "Wall", key: "W", icon: PenLine, hint: "Click to start, click to add segments · type a length + Enter for exact walls · guides snap parallel/perpendicular · Shift = straight · Alt = free · Esc to finish" },
  { id: "rect", label: "Rectangle room", key: "B", icon: Square, hint: "Click two opposite corners to draw four walls at once · type W,L (e.g. 3.6,4.2) + Enter for exact size" },
  { id: "door", label: "Door", key: "D", icon: DoorOpen, hint: "Click on a wall to place a door" },
  { id: "window", label: "Window", key: "N", icon: RectangleHorizontal, hint: "Click on a wall to place a window" },
  { id: "column", label: "Column", key: "C", icon: Columns3, hint: "Click to place a column (snaps to grid and wall ends)" },
  { id: "room", label: "Room label", key: "R", icon: Tag, hint: "Click a room to rename it" },
  { id: "dimension", label: "Dimension", key: "M", icon: MoveHorizontal, hint: "Click two points to measure and annotate · snaps to wall ends" },
  { id: "text", label: "Text note", key: "T", icon: Type, hint: "Click to place a text note" },
  { id: "calibrate", label: "Calibrate", key: "K", icon: Ruler, hint: "Pick two points on the underlay, then enter the real distance" },
];

export const TOOL_BY_KEY: Record<string, ToolId> = Object.fromEntries(TOOLS.map((t) => [t.key.toLowerCase(), t.id]));

export interface WallDefaults {
  kind: WallKind;
  /** metres */
  thickness: number;
}

export const DEFAULT_THICKNESS: Record<WallKind, number> = {
  external: 0.23,
  internal: 0.23,
  partition: 0.115,
};

export const DEFAULT_OPENING_WIDTH: Record<OpeningKind, number> = {
  door: 1.0,
  window: 1.2,
  ventilator: 0.6,
  sliding_door: 1.8,
  opening: 1.0,
};

export const OPENING_TAG_PREFIX: Record<OpeningKind, string> = {
  door: "D",
  window: "W",
  ventilator: "V",
  sliding_door: "SD",
  opening: "O",
};

/** In-progress interactions on the canvas. */
export type Gesture =
  | { kind: "none" }
  | { kind: "pan"; startX: number; startY: number; tx: number; ty: number; button: number }
  | { kind: "zoom-box"; start: Point; out: boolean }
  | { kind: "drag-endpoint"; wallId: string; end: "start" | "end"; joined: { wallId: string; end: "start" | "end" }[] }
  | { kind: "drag-opening"; openingId: string }
  | { kind: "drag-column"; columnId: string; offset: Point }
  | { kind: "drag-object"; objectId: string; offset: Point }
  | { kind: "resize-object"; objectId: string; sx: number; sy: number }
  | { kind: "rotate-object"; objectId: string }
  | { kind: "drag-annotation"; annotationId: string; start: Point; a: Point; b: Point | null }
  | { kind: "marquee"; start: Point; additive: boolean }
  | { kind: "drag-group"; start: Point; base: FloorPlan; refs: ElementRef[] };
