"use client";
// Draw on a screenshot: point at it, frame it, or cover what nobody should see.
import * as React from "react";
import { ArrowUpRight, Pencil, Square, SquareDashed, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Segmented } from "@/components/ui/segmented";
import { toFile } from "@/lib/help/capture";

type Tool = "arrow" | "box" | "pen" | "cover";
type P = [number, number];
interface Mark {
  tool: Tool;
  at: P[];
}

const RED = "#e5322d";

function draw(c: CanvasRenderingContext2D, m: Mark, unit: number) {
  const [a, b] = [m.at[0], m.at.at(-1)!];
  c.strokeStyle = RED;
  c.lineWidth = unit;
  c.lineCap = c.lineJoin = "round";
  if (m.tool === "cover") {
    c.fillStyle = "#14181c";
    c.fillRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
    // seen on a dark ground too
    c.strokeStyle = "rgb(255 255 255 / .55)";
    c.lineWidth = unit / 3;
    c.strokeRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
    return;
  }
  // a light edge keeps the red visible on every ground
  for (const [style, width] of [["rgb(255 255 255 / .9)", unit * 1.9], [RED, unit]] as const) {
    c.strokeStyle = style;
    c.lineWidth = width;
    c.beginPath();
    if (m.tool === "box") c.roundRect(Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), unit * 2);
    else if (m.tool === "pen") m.at.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)));
    else {
      const t = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const head = Math.min(unit * 6, Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.5);
      c.moveTo(...a);
      c.lineTo(...b);
      for (const s of [-0.5, 0.5]) {
        c.moveTo(...b);
        c.lineTo(b[0] - head * Math.cos(t + s), b[1] - head * Math.sin(t + s));
      }
    }
    c.stroke();
  }
}

export function Marker({ file, url, close, save }: { file: File; url: string; close: () => void; save: (f: File) => void }) {
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const [img, setImg] = React.useState<HTMLImageElement | null>(null);
  const [tool, setTool] = React.useState<Tool>("arrow");
  const [marks, setMarks] = React.useState<Mark[]>([]);
  const drag = React.useRef<Mark | null>(null);

  React.useEffect(() => {
    const i = new Image();
    i.onload = () => setImg(i);
    i.src = url;
  }, [url]);

  const paint = React.useCallback(() => {
    const c = canvas.current?.getContext("2d");
    if (!c || !img) return;
    c.drawImage(img, 0, 0);
    const unit = Math.max(3, img.naturalWidth / 320);
    [...marks, ...(drag.current ? [drag.current] : [])].forEach((m) => draw(c, m, unit));
  }, [img, marks]);
  React.useEffect(paint, [paint]);

  const point = (e: React.PointerEvent): P => {
    const r = canvas.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * img!.naturalWidth, ((e.clientY - r.top) / r.height) * img!.naturalHeight];
  };
  const end = () => {
    const m = drag.current;
    drag.current = null;
    if (m && m.at.length > 1) setMarks((l) => [...l, m]);
    else paint();
  };

  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent className="z-[60] flex max-h-[calc(100dvh-1.5rem)] max-w-6xl flex-col gap-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3 pr-8">
          <div>
            <DialogTitle>Show us where</DialogTitle>
            <DialogDescription className="text-[13px]">Drag over the picture. “Cover” hides what is private, for good.</DialogDescription>
          </div>
          <div className="flex items-center gap-2 sm:ml-auto">
            <Segmented<Tool>
              aria-label="Tool"
              value={tool}
              onChange={setTool}
              options={[
                { value: "arrow", label: "Arrow", icon: <ArrowUpRight className="size-3.5" /> },
                { value: "box", label: "Box", icon: <Square className="size-3.5" /> },
                { value: "pen", label: "Pen", icon: <Pencil className="size-3.5" /> },
                { value: "cover", label: "Cover", icon: <SquareDashed className="size-3.5" /> },
              ]}
            />
            <Button variant="outline" size="icon-sm" aria-label="Undo" disabled={!marks.length} onClick={() => setMarks((l) => l.slice(0, -1))}><Undo2 /></Button>
          </div>
        </div>
        <div className="flex min-h-0 flex-1 items-center justify-center overflow-hidden rounded-lg bg-muted">
          {img && (
            <canvas
              ref={canvas}
              width={img.naturalWidth}
              height={img.naturalHeight}
              aria-label="Your picture. Drag to draw on it."
              className="max-h-[calc(100dvh-12rem)] max-w-full cursor-crosshair touch-none"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = { tool, at: [point(e)] };
              }}
              onPointerMove={(e) => {
                const m = drag.current;
                if (!m) return;
                m.at = m.tool === "pen" ? [...m.at, point(e)] : [m.at[0], point(e)];
                paint();
              }}
              onPointerUp={end}
              onPointerCancel={end}
            />
          )}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={close}>Cancel</Button>
          <Button disabled={!marks.length} onClick={() => void toFile(canvas.current!, file.name.replace(/\.\w+$/, "")).then(save)}>Done</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
