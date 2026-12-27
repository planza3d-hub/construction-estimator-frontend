"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowLeft, ArrowUp, ChevronDown, CircleCheck, Copy, Download, Languages, LoaderCircle, Move, Play, Plus, Redo2, Send, Share2, ShieldCheck, Sparkles, Trash2, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { may, useAuth } from "@/lib/auth";
import { LANGUAGES } from "@/lib/marketing/words";
import { type RawChange, type Review, sk, studio, useMedia, useTargets } from "@/lib/studio/api";
import { base64, fileName, loadAll, saveFile, useAssets, useBrand, zip } from "@/lib/studio/assets";
import { artShape, faults, hasArt, mend, place, redesign, reshape } from "@/lib/studio/artist";
import { freeOf } from "@/lib/studio/draw";
import { applyChange, captionText, findings, listed, newId, refOf, sceneWords, toRaw } from "@/lib/studio/design";
import { film, still, timing } from "@/lib/studio/film";
import { type Design, type Drawing, FORMATS, KIND, type PhotoRef, SIZE } from "@/lib/studio/types";
import { STOCK } from "@/lib/studio/design";
import { cn } from "@/lib/utils";
import { copy } from "../bits";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tooltip } from "@/components/ui/tooltip";
import { Handles } from "./arrange";
import { LookPanel, PhotoPanel, PostPanel, type SetDesign, SoundPanel, TextPanel, Versions, setDrawing } from "./panels";
import { PostDialog } from "./post";
import { Player, Stage, loadSounds, useSounds, useTooLong } from "./stage";

export function StudioEditor({ id }: { id: string }) {
  const r = useQuery({ queryKey: [...sk.pieces, id], queryFn: () => studio.piece(id), staleTime: Infinity, retry: 1 });
  if (r.error) return <Card><ErrorState title="This design cannot be opened" error={r.error} onRetry={() => void r.refetch()} /></Card>;
  if (!r.data) return <div className="grid gap-6 lg:grid-cols-[1fr_380px]"><Skeleton className="mx-auto aspect-[4/5] w-full max-w-md" /><Skeleton className="h-96" /></div>;
  return <Editor key={id} start={r.data} />;
}

interface Past { back: Design[]; now: Design; next: Design[]; merge?: string }
type Step = { f: (d: Design) => Design; merge?: string } | "undo" | "redo";
function step(s: Past, a: Step): Past {
  if (a === "undo") return s.back.length ? { back: s.back.slice(0, -1), now: s.back.at(-1)!, next: [s.now, ...s.next] } : s;
  if (a === "redo") return s.next.length ? { back: [...s.back, s.now], now: s.next[0], next: s.next.slice(1) } : s;
  const now = a.f(s.now);
  if (now === s.now) return s;
  return a.merge && a.merge === s.merge ? { ...s, now, next: [] } : { back: [...s.back.slice(-59), s.now], now, next: [], merge: a.merge };
}

const HINTS: Record<Design["kind"], string[]> = {
  image: ["Shorter headline", "Make it more festive", "Ask a question in the headline", "Add three points why us"],
  carousel: ["Shorter words on every page", "Add a page about warranty", "Another first page that makes people stop"],
  video: ["Make it 15 seconds", "A stronger first scene", "Simpler words for the voice"],
};

function Editor({ start }: { start: Design }) {
  const router = useRouter(), q = useQueryClient();
  const can = may(useAuth().user, "marketing");
  const [s, act] = React.useReducer(step, { back: [], now: start, next: [] });
  const d = s.now, { brand, facts } = useBrand();
  const set: SetDesign = React.useCallback((f, merge) => act({ f, merge }), []);
  const [at, setAt] = React.useState(0), index = Math.min(at, d.scenes.length - 1);
  const { assets, ready, broken } = useAssets(d, brand.logo), sounds = useSounds(d);
  const tooLong = useTooLong({ design: d, assets, brand });
  const media = useMedia().data, writer = useTargets().data?.writer;
  const [wish, setWish] = React.useState("");
  const [told, setTold] = React.useState<Pick<RawChange, "changes" | "not_possible"> | null>(null);
  const [check, setCheck] = React.useState(false), [post, setPost] = React.useState(false), [out, setOut] = React.useState<Out | null>(null);
  const [tab, setTab] = React.useState("text"), [arrange, setArrange] = React.useState(false);
  const [picked, setPicked] = React.useState<{ scene: string; i: number } | null>(null), free = !!freeOf(d, d.scenes[index]);
  const chosen = picked?.scene === d.scenes[index].id && picked.i < (freeOf(d, d.scenes[index])?.length ?? 0) ? picked.i : null;
  const choose = (i: number | null) => { setPicked(i === null ? null : { scene: d.scenes[index].id, i }); if (i !== null && tab !== "look") setTab("look"); };

  // ── saving by itself ──
  const saved = React.useRef(start), latest = React.useRef({ d, assets, brand, ready }), busy = React.useRef<Promise<void> | null>(null);
  const [state, setState] = React.useState<"saved" | "saving" | "failed">("saved");
  React.useEffect(() => { latest.current = { d, assets, brand, ready }; });
  const save = React.useCallback(async (): Promise<void> => {
    if (busy.current) await busy.current.catch(() => {});
    const { d: x, assets: a, brand: b, ready: r } = latest.current;
    if (saved.current === x) return;
    const run = async () => {
      setState("saving");
      try {
        const cover = r ? await still(x, 0, a, b, { scale: 480 / 1080, quality: 0.82 }).then(base64) : "";
        await studio.save(x, cover);
        saved.current = x;
        q.setQueryData([...sk.pieces, x.id], x);
        void q.invalidateQueries({ queryKey: sk.pieces, exact: true });
        setState("saved");
      } catch (e) { setState("failed"); throw e; } finally { busy.current = null; }
    };
    busy.current = run();
    return busy.current;
  }, [q]);
  const covered = React.useRef(false);
  React.useEffect(() => {
    if (!can || (saved.current === d && (covered.current || !ready))) return;
    const t = window.setTimeout(() => {
      // a new design gets its first cover once its photos are there
      if (saved.current === d && !covered.current) saved.current = { ...d };
      if (ready) covered.current = true;
      void save().catch((e) => toast.error(`Not saved: ${errorMessage(e)}`));
    }, 1000);
    return () => window.clearTimeout(t);
  }, [d, ready, can, save]);
  React.useEffect(() => {
    if (!can) return;
    const now = () => { if (saved.current !== latest.current.d) void save().catch(() => {}); };
    const hide = () => { if (document.visibilityState === "hidden") now(); };
    document.addEventListener("visibilitychange", hide);
    return () => { document.removeEventListener("visibilitychange", hide); now(); };
  }, [can, save]);
  React.useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || /^(input|textarea)$/i.test((e.target as HTMLElement).tagName)) return;
      const k = e.key.toLowerCase();
      if (k === "z" || k === "y") { e.preventDefault(); act(k === "y" || e.shiftKey ? "redo" : "undo"); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);

  // clips are made in the background; each goes into its scene when it is ready
  React.useEffect(() => {
    for (const x of d.scenes) {
      const m = x.making && media?.find((m) => m.id === x.making);
      if (!m || m.status === "making") continue;
      set((o) => ({ ...o, scenes: o.scenes.map((y) => (y.id === x.id ? { ...y, making: null, clip: m.status === "ready" ? { media: m.id, ai: true } : y.clip } : y)) }));
      if (m.status === "failed") toast.error(m.error ?? "The clip could not be made.");
      else toast.success("A film clip is ready");
    }
  }, [d.scenes, media, set]);

  // ── Claude ──
  const more = (): PhotoRef[] => [...(media ?? []).filter((m) => m.kind === "image" && m.status === "ready").slice(0, 12).map(refOf), ...STOCK.map((p) => ({ stock: p.name }))];
  const change = useMutation({
    mutationFn: async (text: string) => {
      const { now, photos } = toRaw(d, more());
      const before = (await faults(d, brand)).length;
      const r = await studio.change({ kind: d.kind, format: d.format, language: d.language, wish: text, photos: listed(photos), now, scene: d.kind === "image" ? undefined : index, pages: ready ? [await still(d, index, assets, brand, { scale: 0.6, quality: 0.8 }).then(base64)] : undefined });
      return { r, next: await mend(applyChange(d, r, photos, text), brand, before) };
    },
    onSuccess: ({ r, next }) => {
      set((o) => ({ ...next, title: o.title }));
      setTold({ changes: r.changes, not_possible: r.not_possible });
      setWish("");
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const translate = useMutation({
    mutationFn: async (language: string) => {
      const { now, photos } = toRaw(d, []);
      const r = await studio.translate({ kind: d.kind, format: d.format, language, wish: "", now });
      let x: Design = { ...applyChange(d, r, photos, "", language), id: newId(), title: `${d.title.replace(/ \([A-Z][a-z]+\)$/, "")} (${language})`.slice(0, 80), others: [] };
      x.scenes = x.scenes.map((y) => ({ ...y, id: newId(), spoken: null, making: null }));
      x = await mend(x, brand, 0);
      await studio.save(x, "");
      return x;
    },
    onSuccess: (x) => { q.setQueryData([...sk.pieces, x.id], x); toast.success(`Here it is in ${x.language}. The first one stays as it was.`); router.push(`/marketing/create?design=${x.id}`); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const art = useMutation({
    mutationFn: (a: { label: string; run: () => Promise<Design> }) => a.run(),
    onSuccess: (x) => { set((o) => ({ ...x, title: o.title })); setPicked(null); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const reform = (f: Design["format"]) => { if (hasArt(d, f) || d.plain || !artShape(d, f)) set((o) => ({ ...o, format: f })); else art.mutate({ label: "Arranging it for the new shape", run: () => reshape(d, f, brand) }); };
  const anew = () => art.mutate({ label: "Designing it anew. This takes two to three minutes", run: () => redesign(d, brand, more().slice(0, 12)) });
  const missing = () => art.mutate({ label: "Finding a place for it", run: () => place(d, brand) });
  /** Another suggestion may exist only in the shape it was made for. */
  const swap: SetDesign = (f, merge) => { const x = f(d), from = artShape(x, x.format); if (!x.plain && from && from !== x.format) art.mutate({ label: "Arranging it for this shape", run: () => reshape(x, x.format, brand) }); else set(f, merge); };
  const working = change.isPending || translate.isPending || art.isPending;

  // ── files ──
  const share = typeof navigator !== "undefined" && !!navigator.canShare?.({ files: [new File([""], "a.jpg", { type: "image/jpeg" })] }) && matchMedia("(pointer: coarse)").matches;
  const stills = async (formats: Design["format"][]) => {
    // shapes that do not exist yet are arranged first and stay with the design
    const made = await Promise.all(formats.map((f) => reshape(d, f, brand))), files: { name: string; blob: Blob }[] = [], name = fileName(d.title);
    if (formats.some((f) => !hasArt(d, f)) && made.some((x) => hasArt(x, x.format))) set((o) => ({ ...o, scenes: o.scenes.map((s) => ({ ...s, art: Object.assign({}, s.art, ...made.map((x) => { const y = x.scenes.find((z) => z.id === s.id)?.art?.[x.format]; return y ? { [x.format]: y } : {}; })) })) }));
    const x = made.reduce((o, m) => ({ ...o, scenes: o.scenes.map((s, i) => ({ ...s, art: { ...s.art, ...m.scenes[i].art } })) }), d), a = await loadAll(x, brand.logo);
    for (const f of formats) for (const i of d.scenes.keys()) files.push({ name: `${name}${formats.length > 1 ? ` ${FORMATS.find((x) => x.value === f)!.label.replace(/[:]/g, "x")}` : ""}${d.scenes.length > 1 ? ` ${i + 1}` : ""}.jpg`, blob: await still({ ...x, format: f }, i, a, brand, { scale: 2, quality: 0.94 }) });
    return files;
  };
  const give = async (files: { name: string; blob: Blob }[], sharing: boolean) => {
    if (sharing) {
      await navigator.share({ files: files.map((f) => new File([f.blob], f.name, { type: f.blob.type })), text: captionText(d) }).catch((e: Error) => { if (e.name !== "AbortError") throw e; });
    } else if (files.length === 1) saveFile(files[0].blob, files[0].name);
    else saveFile(await zip(files), `${fileName(d.title)}.zip`);
  };
  const download = useMutation({ mutationFn: async (a: { formats: Design["format"][]; sharing?: boolean }) => give(await stills(a.formats), !!a.sharing), onError: (e) => toast.error(errorMessage(e)) });
  const video = () => setOut({ go: (blob) => { if (!share) saveFile(blob, `${fileName(d.title)}.mp4`); }, share });

  const move = (by: -1 | 1) => { const to = index + by; set((o) => { const l = [...o.scenes]; [l[index], l[to]] = [l[to], l[index]]; return { ...o, scenes: l }; }); setAt(to); };
  const list = findings(d, brand, facts, tooLong), stops = list.filter((x) => x.level === "stop").length;
  const page = d.kind === "video" ? "scene" : "page", panel = { d, set, index, brand, assets };
  const byHand = free && can && !working && (d.kind !== "video" || arrange);
  const width = d.format === "wide" ? "max-w-[640px]" : d.format === "story" ? "max-w-[330px]" : d.format === "portrait" ? "max-w-[400px]" : "max-w-[460px]";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button asChild variant="ghost" size="icon-sm" aria-label="Back to all designs"><Link href="/marketing/create"><ArrowLeft /></Link></Button>
        <Input aria-label="Name of the design" value={d.title} maxLength={80} disabled={!can} onChange={(e) => set((o) => ({ ...o, title: e.target.value }), "title")} className="h-8 w-full min-w-0 max-w-96 flex-1 border-transparent bg-transparent font-semibold shadow-none hover:border-input" />
        <span className="text-xs text-muted-foreground max-sm:hidden" role="status">{state === "saving" ? "Saving" : state === "failed" ? <button type="button" className="text-danger underline" onClick={() => void save().catch((e) => toast.error(errorMessage(e)))}>Not saved. Try again</button> : "Saved"}</span>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <Tooltip content="Undo" shortcut="Ctrl Z"><Button variant="ghost" size="icon-sm" aria-label="Undo" disabled={!s.back.length || working} onClick={() => act("undo")}><Undo2 /></Button></Tooltip>
          <Tooltip content="Redo" shortcut="Ctrl Y"><Button variant="ghost" size="icon-sm" aria-label="Redo" disabled={!s.next.length || working} onClick={() => act("redo")}><Redo2 /></Button></Tooltip>
          {can && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="outline" size="sm" loading={translate.isPending} disabled={working || writer === false}>{!translate.isPending && <Languages />} {translate.isPending ? "Writing it anew" : d.language}<ChevronDown /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="max-h-80 overflow-y-auto"><p className="px-2 py-1.5 text-xs text-muted-foreground">Make a copy in</p>{LANGUAGES.filter((l) => l.name !== d.language).map((l) => <DropdownMenuItem key={l.code} onSelect={() => translate.mutate(l.name)}>{l.name}</DropdownMenuItem>)}</DropdownMenuContent>
            </DropdownMenu>
          )}
          {d.kind === "video" ? <Button variant="outline" size="sm" disabled={working || !ready} onClick={video}>{share ? <Share2 /> : <Download />} <span className="max-sm:sr-only">{share ? "Share" : "Download"}</span></Button> : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button variant="outline" size="sm" loading={download.isPending} disabled={working || !ready}>{!download.isPending && <Download />} <span className="max-sm:sr-only">Download</span><ChevronDown /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {share && <DropdownMenuItem onSelect={() => download.mutate({ formats: [d.format], sharing: true })}><Share2 /> Share to WhatsApp and others</DropdownMenuItem>}
                <DropdownMenuItem onSelect={() => download.mutate({ formats: [d.format] })}><Download /> {d.scenes.length > 1 ? `All ${d.scenes.length} pages` : "This picture"}</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => download.mutate({ formats: FORMATS.map((f) => f.value) })}><Copy /> In all four shapes</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          {can && <Button size="sm" disabled={working || !ready} onClick={() => setPost(true)}><Send /> Post</Button>}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_390px]">
        <div className="min-w-0 space-y-4">
          <div className="relative rounded-2xl border bg-muted/50 p-4 sm:p-6">
            <div className={cn("relative mx-auto shadow-xl shadow-black/10 transition-[max-width] duration-300", width)}>
              {!ready ? <Skeleton style={{ aspectRatio: d.format === "wide" ? "1200/630" : d.format === "square" ? "1" : d.format === "story" ? "9/16" : "4/5" }} />
                : d.kind === "video" && !(arrange && free) ? <Player {...{ design: d, assets, brand, sounds, index }} onIndex={setAt} px={d.format === "wide" ? 640 : 460} />
                : <Stage design={d} index={index} assets={assets} brand={brand} px={640} className="rounded-lg" />}
              {ready && byHand && <Handles d={d} index={index} assets={assets} brand={brand} set={set} chosen={chosen} onChoose={choose} />}
              {ready && can && !working && !free && d.kind !== "video" && d.scenes[index].drawings?.map((o, i) => <Handle key={i} o={o} format={d.format} onMove={(x, y) => set(setDrawing(index, i, { x, y }), `move-${i}`)} />)}
            </div>
            {working && <div className="absolute inset-0 flex items-center justify-center rounded-2xl bg-background/65 backdrop-blur-[2px]" role="status"><span className="flex items-center gap-2 rounded-full bg-card px-4 py-2 text-sm font-medium shadow-lg"><LoaderCircle className="size-4 animate-spin" /> {translate.isPending ? "Writing it anew in the other language" : art.isPending ? art.variables.label : "Changing your design"}</span></div>}
            {d.kind === "video" && free && can && <div className="mt-3 text-center"><Button type="button" size="xs" variant="outline" disabled={working || !ready} onClick={() => { setArrange(!arrange); setPicked(null); }}>{arrange ? <><Play /> Back to the video</> : <><Move /> Move things in this scene</>}</Button></div>}
          </div>
          {broken.length > 0 && <Callout tone="warning">A photo of this design could not be loaded. Choose another one under Photo.</Callout>}

          {d.kind !== "image" && (
            <div className="flex items-start gap-2 overflow-x-auto px-1 pb-2 pt-1">
              {d.scenes.map((x, i) => (
                <button key={x.id} type="button" aria-pressed={i === index} aria-label={`${page} ${i + 1}`} onClick={() => setAt(i)} className="w-16 shrink-0 p-0.5 text-center focus-visible:outline-none sm:w-20">
                  <span className={cn("block overflow-hidden rounded-lg border", i === index ? "ring-3 ring-brand" : "opacity-80 hover:opacity-100", tooLong.includes(i) && "ring-2 ring-danger")}><Stage design={d} index={i} assets={assets} brand={brand} px={80} label={`${page} ${i + 1}`} /></span>
                  <span className="tabular mt-1 block text-[11px] text-muted-foreground">{i + 1}{d.kind === "video" && ` · ${timing(d, sounds).each[i].toFixed(1)} s`}</span>
                </button>
              ))}
              {can && (
                <div className="flex shrink-0 flex-col gap-1">
                  <div className="flex gap-1"><Button size="icon-xs" variant="outline" aria-label={`Move this ${page} forward`} disabled={!index} onClick={() => move(-1)}><ArrowUp className="-rotate-90" /></Button><Button size="icon-xs" variant="outline" aria-label={`Move this ${page} back`} disabled={index === d.scenes.length - 1} onClick={() => move(1)}><ArrowDown className="-rotate-90" /></Button></div>
                  <div className="flex gap-1"><Button size="icon-xs" variant="outline" aria-label={`Copy this ${page}`} disabled={d.scenes.length >= 8} onClick={() => { set((o) => ({ ...o, scenes: [...o.scenes.slice(0, index + 1), { ...o.scenes[index], id: newId(), spoken: null }, ...o.scenes.slice(index + 1)] })); setAt(index + 1); }}><Plus /></Button><Button size="icon-xs" variant="outline" aria-label={`Delete this ${page}`} disabled={d.scenes.length <= 2} onClick={() => { set((o) => ({ ...o, scenes: o.scenes.filter((_, n) => n !== index) })); setAt(Math.max(0, index - 1)); }}><Trash2 /></Button></div>
                </div>
              )}
            </div>
          )}
          <Versions d={d} set={can && !working ? swap : () => {}} brand={brand} assets={assets} />

          {can && (
            <Card className="p-3.5">
              <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (wish.trim().length > 2 && !working) change.mutate(wish); }}>
                <Input value={wish} maxLength={1000} disabled={working} onChange={(e) => setWish(e.target.value)} aria-label="What should be different?" placeholder="Say what should be different, in any language" />
                <Button type="submit" disabled={wish.trim().length < 3 || working || writer === false} loading={change.isPending}>{!change.isPending && <Sparkles />} Change</Button>
              </form>
              {told && !change.isPending ? (
                <div className="mt-3 space-y-1.5 text-[13px]" role="status">
                  {told.changes.length > 0 && <p className="flex gap-2"><CircleCheck className="mt-0.5 size-4 shrink-0 text-success" /><span>{told.changes.join(". ")}. <button type="button" className="font-medium underline underline-offset-2" onClick={() => { act("undo"); setTold(null); }}>Take it back</button></span></p>}
                  {told.not_possible.map((x) => <p key={x} className="rounded-lg bg-warning-soft px-3 py-2 text-warning-soft-foreground">{x}</p>)}
                  {!told.changes.length && !told.not_possible.length && <p className="text-muted-foreground">Nothing had to be changed for this. Say it in other words, or change it by hand on the right.</p>}
                </div>
              ) : !working && <div className="mt-2.5 flex flex-wrap gap-1.5">{HINTS[d.kind].map((h) => <button key={h} type="button" onClick={() => setWish(h)} className="rounded-full border px-2.5 py-1 text-xs text-muted-foreground transition hover:border-ring hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{h}</button>)}</div>}
            </Card>
          )}
          {d.understood && <p className="text-[13px] text-muted-foreground">Understood: {d.understood}</p>}
          {d.missing.length > 0 && <p className="text-[13px] text-muted-foreground">This would make it stronger, if you tell it: {d.missing.join(", ")}.</p>}
        </div>

        <Card className="self-start p-4">
          <fieldset disabled={!can || working} className="min-w-0">
            <Tabs value={tab === "sound" && d.kind !== "video" ? "text" : tab} onValueChange={setTab}>
              <TabsList className="flex w-full"><TabsTrigger className="flex-1" value="text">Text</TabsTrigger><TabsTrigger className="flex-1" value="look">Look</TabsTrigger><TabsTrigger className="flex-1" value="photo">Photo</TabsTrigger>{d.kind === "video" && <TabsTrigger className="flex-1" value="sound">Sound</TabsTrigger>}<TabsTrigger className="flex-1" value="post">Post text</TabsTrigger></TabsList>
              {d.scenes.length > 1 && (tab === "text" || tab === "photo") && <p className="mt-3 text-xs font-medium text-muted-foreground">{page === "scene" ? "Scene" : "Page"} {index + 1} of {d.scenes.length}</p>}
              <TabsContent value="text" className="mt-3"><TextPanel {...panel} onPlace={missing} /></TabsContent>
              <TabsContent value="look" className="mt-4"><LookPanel {...panel} chosen={chosen} onChoose={choose} onAnew={anew} onShape={reform} /></TabsContent>
              <TabsContent value="photo" className="mt-3"><PhotoPanel key={d.scenes[index].id} {...panel} /></TabsContent>
              <TabsContent value="sound" className="mt-4"><SoundPanel {...panel} /></TabsContent>
              <TabsContent value="post" className="mt-4 space-y-4"><PostPanel {...panel} /><Button type="button" size="sm" variant="outline" onClick={() => copy(captionText(d), "Text copied")}><Copy /> Copy the text</Button></TabsContent>
            </Tabs>
          </fieldset>
          <button type="button" onClick={() => setCheck(true)} className={cn("mt-4 flex w-full items-center gap-2 rounded-xl p-3 text-left text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", stops ? "bg-danger-soft text-danger-soft-foreground" : "bg-muted/60 hover:bg-muted")}>
            <ShieldCheck className="size-4 shrink-0" /><span className="flex-1">{stops ? list.find((x) => x.level === "stop")!.text : list.length ? `${list.length} thing${list.length > 1 ? "s" : ""} to look at before posting` : "Check it before posting"}</span><span className="font-medium underline underline-offset-2">Look</span>
          </button>
        </Card>
      </div>

      {check && <CheckDialog d={d} list={list} can={can && writer !== false} pages={async () => { const a = await loadAll(d, brand.logo); return Promise.all(d.scenes.slice(0, 8).map((_, i) => still(d, i, a, brand, { scale: d.scenes.length > 1 ? 0.6 : 0.9, quality: 0.85 }).then(base64))); }} onScene={(i) => { setAt(i); setTab("text"); setCheck(false); }} onFix={(x) => { setCheck(false); change.mutate(x); }} onClose={() => setCheck(false)} />}
      {out && <FilmDialog d={d} brand={brand} out={out} onClose={() => setOut(null)} />}
      {post && <PostDialog d={d} brand={brand} list={list} save={save} onClose={() => setPost(false)} onVideo={(go) => setOut({ go, share: false, posting: true })} />}
    </div>
  );
}

/** Over a drawing, so that it can be dragged. */
function Handle({ o, format, onMove }: { o: Drawing; format: Design["format"]; onMove: (x: number, y: number) => void }) {
  const [w, h] = SIZE[format], from = React.useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const to = (v: number) => Math.min(1, Math.max(0, v));
  return (
    <button type="button" aria-label={`Move ${o.name}`} title="Drag to move"
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: o.x, y: o.y, px: e.clientX, py: e.clientY }; }}
      onPointerMove={(e) => { const f = from.current, b = e.currentTarget.parentElement!.getBoundingClientRect(); if (f) onMove(to(f.x + (e.clientX - f.px) / b.width), to(f.y + (e.clientY - f.py) / b.height)); }}
      onPointerUp={() => { from.current = null; }} onPointerCancel={() => { from.current = null; }}
      onKeyDown={(e) => { const m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (m) { e.preventDefault(); onMove(to(o.x + m[0] * 0.01), to(o.y + m[1] * 0.01)); } }}
      className="absolute -translate-x-1/2 -translate-y-1/2 cursor-move touch-none rounded-lg border-2 border-transparent hover:border-dashed hover:border-white focus-visible:border-dashed focus-visible:border-white focus-visible:outline-none"
      style={{ left: `${o.x * 100}%`, top: `${o.y * 100}%`, width: `${o.size * 100}%`, aspectRatio: "1", maxHeight: `${(o.size * w * 100) / h}%` }} />
  );
}

function CheckDialog({ d, list, can, pages, onScene, onFix, onClose }: { d: Design; list: ReturnType<typeof findings>; can: boolean; pages: () => Promise<string[]>; onScene: (i: number) => void; onFix: (x: string) => void; onClose: () => void }) {
  const r = useMutation<Review>({ mutationFn: async () => studio.review({ kind: d.kind, format: d.format, language: d.language, wish: d.wish, pages: await pages(), words: [...d.scenes.map((s) => [...sceneWords(s), d.kind === "video" ? `(voice: ${s.voice})` : ""].join(" / ")), captionText(d)].join("\n") }) });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader><DialogTitle>Before it goes out</DialogTitle><DialogDescription>You answer for your advertising. These things deserve a look.</DialogDescription></DialogHeader>
        <ul className="space-y-2 text-sm">
          {list.map((x) => <li key={x.text} className={cn("flex items-start gap-3 rounded-xl p-3", x.level === "stop" ? "bg-danger-soft text-danger-soft-foreground" : "bg-muted/60")}><span className="flex-1">{x.text}</span>{x.scene !== undefined && d.scenes.length > 1 && <Button size="xs" variant="outline" onClick={() => onScene(x.scene!)}>Show</Button>}</li>)}
          {!list.length && <li className="flex gap-2 text-muted-foreground"><CircleCheck className="size-5 text-success" /> Length, numbers, letters and contacts look right.</li>}
        </ul>
        {can && (
          <div className="space-y-3 border-t pt-4">
            {r.data ? (r.data.ready ? <Callout tone="success" title="Read once more by the AI: nothing to correct" /> : r.data.problems.map((p) => <div key={p.what} className="flex items-start gap-3 rounded-xl border p-3 text-sm"><span className="flex-1">{p.what}</span><Button size="xs" onClick={() => onFix(p.fix)}>Repair</Button></div>)) : (
              <div className="flex flex-wrap items-center gap-3"><p className="flex-1 basis-56 text-[13px] text-muted-foreground">Let the AI look at the finished {KIND[d.kind].toLowerCase()} like a careful reader of {d.language}.</p><Button variant="outline" size="sm" loading={r.isPending} onClick={() => r.mutate()}>{!r.isPending && <ShieldCheck />} {r.isPending ? "Reading every word" : "Check it for me"}</Button></div>
            )}
            {r.error && <p className="text-[13px] text-danger">{errorMessage(r.error)}</p>}
            <p className="text-xs text-muted-foreground">For an important campaign let somebody who speaks {d.language} at home read it too.</p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

interface Out { go: (b: Blob, seconds: number) => void | Promise<void>; share: boolean; posting?: boolean }
function FilmDialog({ d, brand, out, onClose }: { d: Design; brand: ReturnType<typeof useBrand>["brand"]; out: Out; onClose: () => void }) {
  const [p, setP] = React.useState(0), [error, setError] = React.useState(""), [file, setFile] = React.useState<File | null>(null);
  const job = React.useRef({ d, brand, out });
  React.useEffect(() => {
    const stop = new AbortController(), { d, brand, out } = job.current;
    void (async () => {
      try {
        const [assets, sounds] = await Promise.all([loadAll(d, brand.logo), loadSounds(d)]);
        if (stop.signal.aborted) return;
        const r = await film(d, assets, brand, sounds, setP, stop.signal);
        if (stop.signal.aborted) return;
        await out.go(r.blob, r.seconds);
        if (out.share) setFile(new File([r.blob], `${fileName(d.title)}.mp4`, { type: "video/mp4" }));
        else onClose();
      } catch (e) { if (!stop.signal.aborted) setError(errorMessage(e)); }
    })();
    return () => stop.abort();
    // one film per opening
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm" hideClose onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader><DialogTitle>{error ? "The video could not be made" : file ? "Your video is ready" : "Making your video"}</DialogTitle><DialogDescription>{error || (file ? "Send it to WhatsApp, Instagram or any other app." : "Keep this page open and in front until it is done.")}</DialogDescription></DialogHeader>
        {!error && !file && <div className="space-y-2"><Progress value={p * 100} /><p className="tabular text-right text-xs text-muted-foreground">{p > 0 ? `${Math.round(p * 100)}%` : "Preparing the music and photos"}</p></div>}
        <DialogFooter><Button variant="outline" onClick={onClose}>{error || file ? "Close" : "Stop"}</Button>{file && <Button onClick={() => void navigator.share({ files: [file], text: captionText(d) }).catch(() => {})}><Share2 /> Share</Button>}</DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
