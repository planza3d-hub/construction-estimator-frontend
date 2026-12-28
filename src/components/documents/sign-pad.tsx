"use client";
// A signature: drawn with the finger or the mouse, typed, or from a photo.
import * as React from "react";
import { Eraser, ImageUp, PenLine, Type } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { pickFile } from "./pick";

const W = 900, H = 320, INK = "#12306b";
const HANDS = ['"Segoe Script", "Bradley Hand", "Snell Roundhand", cursive', '"Ink Free", "Noteworthy", "Comic Sans MS", cursive', '"Palatino Linotype", Georgia, serif'];
type How = "draw" | "type" | "photo";

/** Cuts the empty rim away, so the signature has a good size on the paper. */
function cut(c: HTMLCanvasElement): string {
  const x = c.getContext("2d")!, d = x.getImageData(0, 0, c.width, c.height).data;
  let l = c.width, t = c.height, r = -1, b = -1;
  for (let i = 3, n = 0; i < d.length; i += 4, n++) if (d[i] > 12) { const px = n % c.width, py = Math.floor(n / c.width); if (px < l) l = px; if (px > r) r = px; if (py < t) t = py; if (py > b) b = py; }
  if (r < 0) return "";
  const o = document.createElement("canvas"), pad = 8;
  o.width = r - l + 1 + pad * 2; o.height = b - t + 1 + pad * 2;
  o.getContext("2d")!.drawImage(c, l - pad, t - pad, o.width, o.height, 0, 0, o.width, o.height);
  return o.toDataURL("image/png");
}

export function SignPad({ name, onChange }: { name: string; onChange: (image: string) => void }) {
  const [how, setHow] = React.useState<How>("draw");
  const [hand, setHand] = React.useState(0);
  const [drawn, setDrawn] = React.useState(false);
  const ref = React.useRef<HTMLCanvasElement>(null);
  const line = React.useRef<{ x: number; y: number; w: number; t: number } | null>(null);
  const clear = React.useCallback(() => { const c = ref.current; c?.getContext("2d")!.clearRect(0, 0, W, H); setDrawn(false); onChange(""); }, [onChange]);
  const at = (e: React.PointerEvent) => { const r = ref.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }; };
  const move = (e: React.PointerEvent) => {
    const a = line.current;
    if (!a) return;
    const x = ref.current!.getContext("2d")!, p = at(e), d = Math.hypot(p.x - a.x, p.y - a.y);
    if (d < 1.5) return;
    // slow is thick, fast is thin, like a pen
    const speed = d / Math.max(1, e.timeStamp - a.t), w = a.w * 0.7 + Math.max(2.2, Math.min(7.5, 8 - speed * 1.6)) * 0.3;
    x.strokeStyle = INK; x.lineCap = "round"; x.lineWidth = w;
    x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(p.x, p.y); x.stroke();
    line.current = { ...p, w, t: e.timeStamp };
    setDrawn(true);
  };
  const end = () => { if (line.current) { line.current = null; onChange(cut(ref.current!)); } };

  React.useEffect(() => {
    if (how !== "type") return;
    const c = document.createElement("canvas");
    c.width = W; c.height = H;
    const x = c.getContext("2d")!;
    x.fillStyle = INK; x.textAlign = "center"; x.textBaseline = "middle";
    let size = 120;
    do { x.font = `italic ${size}px ${HANDS[hand]}`; size -= 6; } while (size > 24 && x.measureText(name).width > W - 60);
    x.fillText(name, W / 2, H / 2);
    onChange(name.trim() ? cut(c) : "");
  }, [how, hand, name, onChange]);

  const photo = () => pickFile("image/*", false, ([f]) => void (async () => {
    if (!f) return;
    try {
      const bmp = await createImageBitmap(f), s = Math.min(1, 1200 / Math.max(bmp.width, bmp.height)), c = document.createElement("canvas");
      c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
      const x = c.getContext("2d", { willReadFrequently: true })!;
      x.drawImage(bmp, 0, 0, c.width, c.height);
      // the paper goes away: what is not clearly darker than the lightest part becomes clear
      const im = x.getImageData(0, 0, c.width, c.height), d = im.data, bins = new Uint32Array(256);
      for (let i = 0; i < d.length; i += 4) bins[Math.round((d[i] + d[i + 1] + d[i + 2]) / 3)]++;
      let paper = 255, seen = 0;
      while (paper > 0 && (seen += bins[paper]) < (c.width * c.height) / 3) paper--;
      for (let i = 0; i < d.length; i += 4) { const v = (d[i] + d[i + 1] + d[i + 2]) / 3, dark = Math.max(0, Math.min(1, (paper - 28 - v) / 50)); d[i + 3] = Math.round(dark * 255); }
      x.putImageData(im, 0, 0);
      const out = cut(c), view = ref.current!.getContext("2d")!;
      if (!out) throw new Error("No signature could be seen on this picture. Take it on white paper in good light.");
      const i = new Image();
      i.src = out; await i.decode();
      const k = Math.min((W - 40) / i.width, (H - 40) / i.height);
      view.clearRect(0, 0, W, H); view.drawImage(i, (W - i.width * k) / 2, (H - i.height * k) / 2, i.width * k, i.height * k);
      setDrawn(true); onChange(cut(ref.current!));
    } catch (e) { toast.error(errorMessage(e)); }
  })());
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Segmented aria-label="How to sign" value={how} onChange={(h) => { setHow(h); clear(); }} options={[{ value: "draw", label: "Draw", icon: <PenLine /> }, { value: "type", label: "Type", icon: <Type /> }, { value: "photo", label: "Photo", icon: <ImageUp /> }]} />
        {drawn && how !== "type" && <Button type="button" size="xs" variant="ghost" onClick={clear}><Eraser /> Again</Button>}
      </div>
      {how === "type" ? (
        <div className="grid gap-2 sm:grid-cols-3">{HANDS.map((h, i) => <button key={h} type="button" aria-pressed={hand === i} onClick={() => setHand(i)} className={cn("h-20 truncate rounded-lg border bg-white px-2 text-xl italic text-[#12306b]", hand === i && "border-foreground ring-1 ring-foreground")} style={{ fontFamily: h }}>{name || "Your name"}</button>)}</div>
      ) : (
        <div className="relative rounded-lg border bg-white">
          <canvas ref={ref} width={W} height={H} aria-label="Field to sign in" className={cn("block w-full touch-none rounded-lg", how === "draw" && "cursor-crosshair")}
            onPointerDown={(e) => { if (how !== "draw") return; e.currentTarget.setPointerCapture(e.pointerId); line.current = { ...at(e), w: 5, t: e.timeStamp }; }} onPointerMove={move} onPointerUp={end} onPointerCancel={end} />
          {!drawn && (how === "draw" ? <span className="pointer-events-none absolute inset-x-6 bottom-8 border-t border-dashed border-zinc-300 pt-1 text-center text-xs text-zinc-400">Sign here with your finger or the mouse</span> : <button type="button" onClick={photo} className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 text-sm text-zinc-500"><ImageUp className="size-6" /> Photo of your signature on white paper</button>)}
        </div>
      )}
    </div>
  );
}
