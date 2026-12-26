// Document state for the plan editor: the plan plus undo/redo history.
// Transient UI state (tool, selection, hover, drafts) lives in the component.
import type { Annotation, FloorPlan, PlacedObject } from "@/lib/types";

const HISTORY_LIMIT = 200;

export interface EditorDoc {
  plan: FloorPlan;
  /** Last plan known to be persisted; `plan !== saved` ⇒ unsaved changes. */
  saved: FloorPlan;
  past: FloorPlan[];
  future: FloorPlan[];
}

export type Recipe = (plan: FloorPlan) => FloorPlan;

export type EditorAction =
  /** Apply an edit and record the previous plan in history. */
  | { type: "commit"; recipe: Recipe }
  /** Snapshot the current plan (start of a drag); follow with `preview`s. */
  | { type: "checkpoint" }
  /** Apply an edit without a history entry (live drag updates). */
  | { type: "preview"; recipe: Recipe }
  /** Follow-up of an edit the user did not make (rooms from walls): no step of its own to undo. */
  | { type: "derive"; recipe: Recipe }
  | { type: "undo" }
  | { type: "redo" }
  /** Server acknowledged `sent` and returned `returned`. */
  | { type: "saved"; sent: FloorPlan; returned: FloorPlan }
  /** Replace the document with the server's copy (someone else's version). */
  | { type: "load"; plan: FloorPlan };

export function initEditor(plan: FloorPlan): EditorDoc {
  return { plan, saved: plan, past: [], future: [] };
}

function pushPast(past: FloorPlan[], p: FloorPlan): FloorPlan[] {
  const next = [...past, p];
  return next.length > HISTORY_LIMIT ? next.slice(next.length - HISTORY_LIMIT) : next;
}

export function editorReducer(state: EditorDoc, action: EditorAction): EditorDoc {
  switch (action.type) {
    case "commit": {
      const next = action.recipe(state.plan);
      if (next === state.plan) return state;
      return { ...state, plan: next, past: pushPast(state.past, state.plan), future: [] };
    }
    case "checkpoint":
      return { ...state, past: pushPast(state.past, state.plan), future: [] };
    case "derive":
    case "preview": {
      const next = action.recipe(state.plan);
      return next === state.plan ? state : { ...state, plan: next };
    }
    case "undo": {
      if (state.past.length === 0) return state;
      const prev = state.past[state.past.length - 1];
      return { ...state, plan: prev, past: state.past.slice(0, -1), future: [state.plan, ...state.future] };
    }
    case "redo": {
      if (state.future.length === 0) return state;
      const [next, ...rest] = state.future;
      return { ...state, plan: next, past: pushPast(state.past, state.plan), future: rest };
    }
    case "saved": {
      // If nothing changed while the request was in flight, adopt the server's version.
      if (state.plan === action.sent) return { ...state, plan: action.returned, saved: action.returned };
      return { ...state, saved: action.sent };
    }
    case "load":
      return initEditor(action.plan);
    default:
      return state;
  }
}

// ---------------------------------------------------------------- recipes

export const recipes = {
  removeElement:
    (kind: "wall" | "opening" | "room" | "column" | "object" | "annotation", id: string): Recipe =>
    (p) => {
      switch (kind) {
        case "object":
          return { ...p, objects: (p.objects ?? []).filter((o) => o.id !== id) };
        case "annotation":
          return { ...p, annotations: (p.annotations ?? []).filter((a) => a.id !== id) };
        case "wall":
          return {
            ...p,
            walls: p.walls.filter((w) => w.id !== id),
            openings: p.openings.filter((o) => o.wall_id !== id),
          };
        case "opening":
          return { ...p, openings: p.openings.filter((o) => o.id !== id) };
        case "room":
          return { ...p, rooms: p.rooms.filter((r) => r.id !== id) };
        case "column":
          return { ...p, columns: p.columns.filter((c) => c.id !== id) };
      }
    },
  patchPlan:
    (patch: Partial<FloorPlan>): Recipe =>
    (p) => ({ ...p, ...patch }),
  addObject:
    (o: PlacedObject): Recipe =>
    (p) => ({ ...p, objects: [...(p.objects ?? []), o] }),
  patchObject:
    (id: string, patch: Partial<PlacedObject>): Recipe =>
    (p) => ({ ...p, objects: (p.objects ?? []).map((o) => (o.id === id ? { ...o, ...patch } : o)) }),
  addAnnotation:
    (a: Annotation): Recipe =>
    (p) => ({ ...p, annotations: [...(p.annotations ?? []), a] }),
  patchAnnotation:
    (id: string, patch: Partial<Annotation>): Recipe =>
    (p) => ({ ...p, annotations: (p.annotations ?? []).map((a) => (a.id === id ? { ...a, ...patch } : a)) }),
};
