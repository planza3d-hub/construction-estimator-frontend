"use client";
// Pan / zoom state for the plan canvas. World is metres with Y up; screen Y down.
//   screen.x =  world.x * scale + tx
//   screen.y = -world.y * scale + ty
import * as React from "react";
import type { Point } from "@/lib/types";
import type { BBox } from "@/lib/geometry";

export interface View {
  /** Pixels per metre. */
  scale: number;
  tx: number;
  ty: number;
}

export const BASE_SCALE = 50; // px per metre shown as 100 %
export const MIN_SCALE = 2;
export const MAX_SCALE = 2000;

export const toScreen = (v: View, p: Point): Point => ({ x: p.x * v.scale + v.tx, y: -p.y * v.scale + v.ty });
export const toWorld = (v: View, s: Point): Point => ({ x: (s.x - v.tx) / v.scale, y: -(s.y - v.ty) / v.scale });

export function fitView(bbox: BBox | null, width: number, height: number, padding = Math.min(84, Math.max(58, Math.min(width, height) * 0.12))): View {
  if (!bbox || width <= 0 || height <= 0) {
    // Default: origin near bottom-left, 50 px/m.
    return { scale: BASE_SCALE, tx: 80, ty: Math.max(height - 80, 200) };
  }
  const w = Math.max(bbox.maxX - bbox.minX, 1);
  const h = Math.max(bbox.maxY - bbox.minY, 1);
  const s = Math.min(Math.max((width - padding * 2) / w, MIN_SCALE), Math.min((height - padding * 2) / h, MAX_SCALE));
  const cx = (bbox.minX + bbox.maxX) / 2;
  const cy = (bbox.minY + bbox.maxY) / 2;
  return { scale: s, tx: width / 2 - cx * s, ty: height / 2 + cy * s };
}

/** Zoom by `factor` keeping the screen point `anchor` fixed. */
export function zoomAt(v: View, factor: number, anchor: Point): View {
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, v.scale * factor));
  const k = scale / v.scale;
  return { scale, tx: anchor.x - (anchor.x - v.tx) * k, ty: anchor.y - (anchor.y - v.ty) * k };
}

export interface ViewportApi {
  view: View;
  size: { width: number; height: number };
  setView: React.Dispatch<React.SetStateAction<View>>;
  fit: () => void;
  /** Frame a world box (zoom window / zoom to selection). */
  zoomTo: (bbox: BBox, padding?: number) => void;
  zoomBy: (factor: number) => void;
  panBy: (dx: number, dy: number) => void;
}

/**
 * Tracks the container size, keeps the plan fitted until the person touches it, and
 * zooms on wheel (non-passive listener so the page doesn't scroll).
 */
export function useViewport(
  containerRef: React.RefObject<HTMLElement | null>,
  getBounds: () => BBox | null,
): ViewportApi {
  const [view, setView] = React.useState<View>({ scale: BASE_SCALE, tx: 80, ty: 400 });
  const [size, setSize] = React.useState({ width: 0, height: 0 });
  // panels open and close while the page is loading; only a view someone chose is kept
  const touched = React.useRef(false);

  const onResize = React.useEffectEvent((width: number, height: number) => {
    setSize({ width, height });
    if (!touched.current && width > 0 && height > 0) {
      setView(fitView(getBounds(), width, height));
    }
  });

  React.useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0]?.contentRect;
      if (r) onResize(r.width, r.height);
    });
    ro.observe(el);
    const touch = () => (touched.current = true);
    el.addEventListener("pointerdown", touch, true);
    return () => {
      ro.disconnect();
      el.removeEventListener("pointerdown", touch, true);
    };
  }, [containerRef]);

  React.useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      // over the 3D view the wheel belongs to that view and its panels, not to the plan underneath
      if (e.target instanceof Element && e.target.closest("[data-covers-plan]")) {
        if (e.ctrlKey) e.preventDefault(); // no page zoom
        return;
      }
      e.preventDefault();
      touched.current = true;
      const rect = el.getBoundingClientRect();
      const anchor = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      if (e.ctrlKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
        const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
        setView((v) => zoomAt(v, factor, anchor));
      } else {
        setView((v) => ({ ...v, tx: v.tx - e.deltaX, ty: v.ty - e.deltaY }));
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [containerRef]);

  const fit = React.useCallback(() => {
    setView(fitView(getBounds(), size.width, size.height));
  }, [getBounds, size.width, size.height]);

  const zoomTo = React.useCallback(
    (bbox: BBox, padding = 32) => {
      touched.current = true;
      // tiny boxes (a single column, a point) still get a sensible frame of at least 1.5 m
      const cx = (bbox.minX + bbox.maxX) / 2;
      const cy = (bbox.minY + bbox.maxY) / 2;
      const hw = Math.max((bbox.maxX - bbox.minX) / 2, 0.75);
      const hh = Math.max((bbox.maxY - bbox.minY) / 2, 0.75);
      setView(fitView({ minX: cx - hw, maxX: cx + hw, minY: cy - hh, maxY: cy + hh }, size.width, size.height, padding));
    },
    [size.width, size.height],
  );

  const zoomBy = React.useCallback(
    (factor: number) => {
      touched.current = true;
      setView((v) => zoomAt(v, factor, { x: size.width / 2, y: size.height / 2 }));
    },
    [size.width, size.height],
  );

  const panBy = React.useCallback((dx: number, dy: number) => setView((v) => ({ ...v, tx: v.tx + dx, ty: v.ty + dy })), []);

  return { view, size, setView, fit, zoomTo, zoomBy, panBy };
}
