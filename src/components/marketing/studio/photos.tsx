"use client";
import * as React from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Film, ImagePlus, Images, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { useAct } from "@/lib/marketing/hooks";
import { sk, studio, useMedia, useTargets } from "@/lib/studio/api";
import { finishAi, upload } from "@/lib/studio/assets";
import { STOCK, refOf, stockAlt, stockUrl } from "@/lib/studio/design";
import { photoKey } from "@/lib/studio/draw";
import type { Format, Media, PhotoRef } from "@/lib/studio/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Textarea } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/states";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

/** A picture behind the sign-in, as an address the page can show. */
export function useBlobUrl(key: readonly unknown[], get: () => Promise<Blob>): string | null {
  const b = useQuery({ queryKey: ["studio-file", ...key], queryFn: get, staleTime: Infinity, retry: 1 }).data;
  const [url, setUrl] = React.useState<string | null>(null);
  React.useEffect(() => {
    if (!b) return;
    const u = URL.createObjectURL(b);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [b]);
  return url;
}
function MediaThumb({ id, alt, className }: { id: string; alt: string; className?: string }) {
  const url = useBlobUrl(["small", id], () => studio.file(id, true));
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img src={url} alt={alt} className={className} /> : <Skeleton className={className} />;
}
export function Thumb({ photo, className }: { photo: PhotoRef; className?: string }) {
  const c = cn("size-full object-cover", className);
  // eslint-disable-next-line @next/next/no-img-element
  return "media" in photo ? <MediaThumb id={photo.media} alt="" className={c} /> : <img src={stockUrl(photo.stock, 960)} alt={stockAlt(photo.stock)} className={c} loading="lazy" />;
}

export function useUpload(done?: (m: Media[]) => void) {
  const q = useQueryClient();
  const [busy, setBusy] = React.useState(0);
  const run = async (files: File[]) => {
    const out: Media[] = [];
    setBusy(files.length);
    for (const f of files.slice(0, 30)) {
      try { out.push(await upload(f)); } catch (e) { toast.error(errorMessage(e)); }
      setBusy((n) => n - 1);
    }
    setBusy(0);
    await q.invalidateQueries({ queryKey: sk.media });
    if (out.length) done?.(out);
  };
  return { busy, run };
}
export function UploadButton({ onDone, children, ...props }: { onDone?: (m: Media[]) => void } & React.ComponentProps<typeof Button>) {
  const input = React.useRef<HTMLInputElement>(null);
  const up = useUpload(onDone);
  return (
    <>
      <Button type="button" variant="outline" {...props} loading={up.busy > 0} onClick={() => input.current?.click()}>{!up.busy && <ImagePlus />} {up.busy ? `${up.busy} to go` : (children ?? "Upload photos")}</Button>
      <input ref={input} type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/quicktime" className="sr-only" tabIndex={-1} aria-label="Upload photos" onChange={(e) => { void up.run([...(e.target.files ?? [])]); e.target.value = ""; }} />
    </>
  );
}

export function NotConnected({ children }: { children: React.ReactNode }) {
  return <Callout icon={<Sparkles />} action={<Button asChild size="sm" variant="outline"><Link href="/marketing/setup">Set up</Link></Button>}>{children}</Callout>;
}

const EXAMPLES = ["Modern two-storey villa in Mysuru at dusk, warm lights in all windows, small garden, wet stone path", "Bright South Indian living room, teak furniture, white walls, brass lamp, morning sun", "Engineer in a helmet checking steel bars of a new house, early morning, Karnataka"];

/** Makes one AI photo; with `base` it changes that photo. */
export function AiPhoto({ format, start = "", base, onDone }: { format: Format; start?: string; base?: PhotoRef | null; onDone: (p: PhotoRef) => void }) {
  const [prompt, setPrompt] = React.useState(start);
  const [use, setUse] = React.useState(false);
  const own = base && "media" in base ? base.media : undefined;
  const on = useTargets().data?.pictures;
  const make = useAct(async () => {
    const m = await studio.picture({ prompt, format, base: use ? own : undefined });
    return finishAi(m.id);
  }, { done: "The photo is ready", then: (m) => onDone(refOf(m)) });
  if (on === false) return <NotConnected>AI photos need a Google key of your company, about ₹5 per photo. An admin adds it once under Set up.</NotConnected>;
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); make.mutate(undefined); }}>
      {own && (
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant={use ? "outline" : "soft"} aria-pressed={!use} onClick={() => setUse(false)}>A new photo</Button>
          <Button type="button" size="sm" variant={use ? "soft" : "outline"} aria-pressed={use} onClick={() => { setUse(true); if (prompt === start) setPrompt(""); }}>Change the present photo</Button>
        </div>
      )}
      <Field label={use ? "What should be different?" : "What should the photo show?"} htmlFor="ai-prompt">
        <Textarea id="ai-prompt" value={prompt} maxLength={1500} onChange={(e) => setPrompt(e.target.value)} placeholder={use ? "e.g. evening light, clean the ground, green lawn in front" : EXAMPLES[0]} className="min-h-24" />
      </Field>
      {!use && !prompt && <div className="flex flex-col items-start gap-1.5">{EXAMPLES.map((x) => <button key={x} type="button" onClick={() => setPrompt(x)} className="rounded-lg bg-muted px-3 py-1.5 text-left text-xs hover:bg-accent">{x}</button>)}</div>}
      <p className="text-xs text-muted-foreground">Google charges your company about ₹5. The finished design carries the label &quot;AI-generated image&quot;. Never show an AI photo as a house you have built.</p>
      <Button type="submit" loading={make.isPending} disabled={prompt.trim().length < 3}>{!make.isPending && <Sparkles />} {make.isPending ? "Making the photo, up to a minute" : "Make the photo"}</Button>
    </form>
  );
}

function Tile({ on, onClick, label, children, corner }: { on: boolean; onClick: () => void; label: string; children: React.ReactNode; corner?: React.ReactNode }) {
  return (
    <div className="group relative">
      <button type="button" aria-pressed={on} aria-label={label} onClick={onClick} className={cn("relative block aspect-[4/3] w-full overflow-hidden rounded-lg bg-muted transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2", on ? "ring-3 ring-brand" : "hover:brightness-95")}>
        {children}
        {on && <span className="absolute left-1.5 top-1.5 flex size-5 items-center justify-center rounded-full bg-brand text-brand-foreground"><Check className="size-3.5" strokeWidth={3} /></span>}
      </button>
      {corner}
    </div>
  );
}

/** Own photos, ready-made ones and AI. With `many` several can be chosen. */
export function PhotoDialog({ open, onClose, onChoose, chosen, many, clips, format, prompt, base }: {
  open: boolean; onClose: () => void; onChoose: (p: PhotoRef[], clip?: Media) => void; chosen: PhotoRef[]; many?: boolean; clips?: boolean; format: Format; prompt?: string; base?: PhotoRef | null;
}) {
  const media = useMedia();
  const [sel, setSel] = React.useState<PhotoRef[]>(chosen);
  const [away, setAway] = React.useState<Media | null>(null);
  const remove = useAct((id: string) => studio.deleteMedia(id), { done: "Photo deleted", then: (_, id) => { setSel((s) => s.filter((p) => photoKey(p) !== id)); setAway(null); } });
  const list = (media.data ?? []).filter((m) => m.status === "ready" && (m.kind === "image" || (clips && m.kind === "video")));
  const has = (p: PhotoRef) => sel.some((x) => photoKey(x) === photoKey(p));
  const pick = (p: PhotoRef, clip?: Media) => {
    if (many) setSel(has(p) ? sel.filter((x) => photoKey(x) !== photoKey(p)) : [...sel, p].slice(-24));
    else onChoose([p], clip);
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader><DialogTitle>{many ? "Which photos may be used?" : "Choose a photo"}</DialogTitle><DialogDescription>Real photos of your own work convince customers most.</DialogDescription></DialogHeader>
        <Tabs defaultValue={list.length || media.isPending ? "own" : "stock"}>
          <TabsList><TabsTrigger value="own"><Images /> Your photos</TabsTrigger><TabsTrigger value="stock">Ready-made</TabsTrigger><TabsTrigger value="ai"><Sparkles /> Make with AI</TabsTrigger></TabsList>
          <TabsContent value="own" className="mt-4 space-y-3">
            <div className="flex items-center justify-between gap-3"><p className="text-xs text-muted-foreground">JPG, PNG or short MP4 clips from your sites.</p><UploadButton size="sm" onDone={(m) => { const p = m.filter((x) => x.kind === "image").map(refOf); if (many) setSel((s) => [...s, ...p].slice(-24)); }} /></div>
            {media.isPending ? <Skeleton className="h-48" /> : !list.length ? <EmptyState compact icon={<Images />} title="No photos yet" description="Upload pictures of finished houses, interiors and your sites." /> : (
              <div className="grid max-h-[50vh] grid-cols-2 gap-3 overflow-y-auto p-1 sm:grid-cols-4">
                {list.map((m) => (
                  <Tile key={m.id} on={m.kind === "image" && has(refOf(m))} label={m.name || "Photo"} onClick={() => (m.kind === "image" ? pick(refOf(m)) : pick(refOf(m), m))}
                    corner={<Button size="icon-xs" variant="secondary" aria-label={`Delete ${m.name}`} className="absolute right-1.5 top-1.5 opacity-0 shadow focus-visible:opacity-100 group-hover:opacity-100 pointer-coarse:opacity-100" onClick={() => setAway(m)}><Trash2 /></Button>}>
                    {m.kind === "image" || m.origin === "upload" ? <MediaThumb id={m.id} alt={m.name} className="size-full object-cover" /> : <span className="flex size-full flex-col items-center justify-center gap-1 bg-neutral-800 p-2 text-[11px] text-white"><Film className="size-5" /><span className="line-clamp-2">{m.prompt}</span></span>}
                    {(m.origin === "ai" || m.kind === "video") && <span className="absolute bottom-1.5 left-1.5 rounded bg-black/65 px-1.5 text-[10px] font-medium leading-4 text-white">{[m.origin === "ai" && "AI", m.kind === "video" && `${Math.round(m.seconds ?? 0)} s`].filter(Boolean).join(" · ")}</span>}
                  </Tile>
                ))}
              </div>
            )}
          </TabsContent>
          <TabsContent value="stock" className="mt-4 space-y-3">
            <p className="text-xs text-muted-foreground">Free photos for general posts. They do not show your work, so never call them your project.</p>
            <div className="grid max-h-[50vh] grid-cols-2 gap-3 overflow-y-auto p-1 sm:grid-cols-4">
              {STOCK.map((p) => <Tile key={p.name} on={has({ stock: p.name })} label={p.alt} onClick={() => pick({ stock: p.name })}><Thumb photo={{ stock: p.name }} /></Tile>)}
            </div>
          </TabsContent>
          <TabsContent value="ai" className="mt-4"><AiPhoto format={format} start={prompt} base={base} onDone={(p) => (many ? setSel([...sel, p]) : onChoose([p]))} /></TabsContent>
        </Tabs>
        {many && <DialogFooter className="items-center"><p className="mr-auto text-[13px] text-muted-foreground">{sel.length ? `${sel.length} chosen` : "None chosen: the software picks fitting ones"}</p>{!!sel.length && <Button variant="ghost" onClick={() => setSel([])}>Clear</Button>}<Button onClick={() => onChoose(sel)}>Done</Button></DialogFooter>}
        <ConfirmDialog open={!!away} onOpenChange={(o) => !o && setAway(null)} destructive title="Delete this photo?" description="It cannot be brought back. Finished downloads and posts stay." confirmLabel="Delete" loading={remove.isPending} onConfirm={() => away && remove.mutate(away.id)} />
      </DialogContent>
    </Dialog>
  );
}
