"use client";
import * as React from "react";
import { TOOL_BY_KEY, type ToolId } from "./tools";

export interface ShortcutHandlers {
  setTool: (t: ToolId) => void;
  undo: () => void;
  redo: () => void;
  remove: () => void;
  escape: () => void;
  fit: () => void;
  /** Shift+F: frame the selection. */
  fitSelection?: () => void;
  /** [ and ] fold the library / properties panels. */
  toggleLibrary?: () => void;
  toggleInspector?: () => void;
  save: () => void;
  zoomIn: () => void;
  zoomOut: () => void;
  setSpace: (down: boolean) => void;
  setShift: (down: boolean) => void;
  /** Rotate the selected/armed item by 90°; return false if nothing to rotate. */
  rotate?: () => boolean;
  duplicate?: () => void;
  /** Move the selection; return false if nothing moved. */
  nudge?: (dx: number, dy: number) => boolean;
  selectAll?: () => void;
  copy?: () => void;
  cut?: () => void;
  paste?: () => void;
  toggleLengths?: () => void;
  /** Typed length while drawing; return true if the key was used. */
  typeKey?: (key: string) => boolean;
  /** When true (e.g. the 3D view is open) only Ctrl+S / undo / redo stay active. */
  paused?: boolean;
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable || target.getAttribute("role") === "combobox";
}

/** Global keyboard shortcuts for the editor (ignored while typing in a field). */
export function useEditorShortcuts(handlers: ShortcutHandlers): void {
  const onKeyDown = React.useEffectEvent((e: KeyboardEvent) => {
    if (e.key === "Shift") handlers.setShift(true);
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === "s") {
      e.preventDefault();
      handlers.save();
      return;
    }
    if (isTyping(e.target)) return;
    if (handlers.paused && !(mod && ["z", "y"].includes(e.key.toLowerCase()))) return;
    if (mod && e.key.toLowerCase() === "z") {
      e.preventDefault();
      if (e.shiftKey) handlers.redo();
      else handlers.undo();
      return;
    }
    if (mod && e.key.toLowerCase() === "d") {
      e.preventDefault();
      handlers.duplicate?.();
      return;
    }
    if (mod && !e.shiftKey && !e.altKey) {
      const k = e.key.toLowerCase();
      const map: Record<string, (() => void) | undefined> = { a: handlers.selectAll, c: handlers.copy, x: handlers.cut, v: handlers.paste };
      const fn = map[k];
      if (fn) {
        e.preventDefault();
        fn();
        return;
      }
    }
    if (!mod && !e.altKey && handlers.typeKey?.(e.key)) {
      e.preventDefault();
      return;
    }
    if (mod && e.key.toLowerCase() === "y") {
      e.preventDefault();
      handlers.redo();
      return;
    }
    if (mod || e.altKey) return;
    if (e.key === " ") {
      e.preventDefault();
      handlers.setSpace(true);
      return;
    }
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      handlers.remove();
      return;
    }
    if (e.key === "Escape") {
      handlers.escape();
      return;
    }
    if (e.key.startsWith("Arrow") && handlers.nudge) {
      const step = e.shiftKey ? 0.5 : 0.05;
      const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
      const d = moves[e.key];
      if (d && handlers.nudge(d[0], d[1])) {
        e.preventDefault();
        return;
      }
    }
    if (e.key === "+" || e.key === "=") return handlers.zoomIn();
    if (e.key === "-" || e.key === "_") return handlers.zoomOut();
    const k = e.key.toLowerCase();
    if (k === "f") return e.shiftKey && handlers.fitSelection ? handlers.fitSelection() : handlers.fit();
    if (k === "l" && handlers.toggleLengths) return handlers.toggleLengths();
    if (k === "[" && handlers.toggleLibrary) return handlers.toggleLibrary();
    if (k === "]" && handlers.toggleInspector) return handlers.toggleInspector();
    if (k === "r" && handlers.rotate?.()) return;
    const tool = TOOL_BY_KEY[k];
    if (tool) handlers.setTool(tool);
  });

  const onKeyUp = React.useEffectEvent((e: KeyboardEvent) => {
    if (e.key === " ") handlers.setSpace(false);
    if (e.key === "Shift") handlers.setShift(false);
  });

  const onBlur = React.useEffectEvent(() => {
    handlers.setSpace(false);
    handlers.setShift(false);
  });

  React.useEffect(() => {
    const down = (e: KeyboardEvent) => onKeyDown(e);
    const up = (e: KeyboardEvent) => onKeyUp(e);
    const blur = () => onBlur();
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", blur);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", blur);
    };
  }, []);
}
