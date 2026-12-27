"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowUpRight, CalendarClock, Clapperboard, Copy, GalleryHorizontalEnd, Image as ImageIcon, Images, Lightbulb, MoreHorizontal, Palette, Sparkles, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { may, useAuth } from "@/lib/auth";
import { formatRelative } from "@/lib/format";
import { useAct } from "@/lib/marketing/hooks";
import { fromLocalInput, languageOptions, toLocalInput } from "@/lib/marketing/words";
import { sk, studio, useMedia, usePieces, usePosts, useTargets } from "@/lib/studio/api";
import { base64, useAssets, useBrand } from "@/lib/studio/assets";
import { type Progress, create } from "@/lib/studio/artist";
import { STOCK, newId, refOf } from "@/lib/studio/design";
import { type Brand, CHANNEL, type Design, FORMATS, type Format, KIND, type Kind, type PhotoRef, type PieceRow, type Post, SIZE } from "@/lib/studio/types";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { BrandDialog } from "./brand";
import { Facebook, Instagram, Youtube } from "./icons";
import { PhotoDialog, Thumb, useBlobUrl } from "./photos";
import { Stage } from "./stage";

export const KIND_ICON = { image: ImageIcon, carousel: GalleryHorizontalEnd, video: Clapperboard };
export const CHANNEL_ICON = { instagram: Instagram, facebook: Facebook, youtube: Youtube };

const START: { kind: Kind; language?: string; text: string; wish: string }[] = [
  { kind: "image", language: "Kannada", text: "Kannada villa post", wish: "Invite families in Mysuru to talk to us about building their own villa. Warm and proud tone." },
  { kind: "video", text: "Reel: how we build", wish: "Short video showing how we build a house step by step: plan, foundation, structure, finishing, keys. End with an invitation to call." },
  { kind: "image", language: "Kannada", text: "Festival greeting", wish: "Greeting for the next big festival in Karnataka, for our customers and their families." },
  { kind: "carousel", text: "Tips before building", wish: "Five things to check before you give your house to a contractor." },
];
const DRAFT = "studio.wish";

export function StudioHome() {
  const { user } = useAuth();
  const can = may(user, "marketing");
  const [brand, setBrand] = React.useState(false);
  const b = useBrand();
  return (
    <div className="space-y-6">
      {can && (b.loaded ? <WishBox brand={b.brand} language={b.language} onBrand={() => setBrand(true)} noLogo={!b.brand.logo} /> : <Skeleton className="h-96 rounded-xl" />)}
      <Posts can={can} />
      <Pieces can={can} />
      {brand && <BrandDialog onClose={() => setBrand(false)} />}
    </div>
  );
}

function WishBox({ brand, language: usual, onBrand, noLogo }: { brand: Brand; language: string; onBrand: () => void; noLogo: boolean }) {
  const router = useRouter(), q = useQueryClient();
  const old = React.useMemo(() => { try { return JSON.parse(sessionStorage.getItem(DRAFT) ?? "{}") as { wish?: string; kind?: Kind; format?: Format; language?: string }; } catch { return {}; } }, []);
  const [wish, setWish] = React.useState(old.wish ?? "");
  const [kind, setKind] = React.useState<Kind>(old.kind ?? "image");
  const [format, setFormat] = React.useState<Format>(old.format ?? "portrait");
  const [language, setLanguage] = React.useState(old.language ?? usual);
  const [photos, setPhotos] = React.useState<PhotoRef[]>([]);
  const [choose, setChoose] = React.useState(false);
  const [ideas, setIdeas] = React.useState(false);
  const own = useMedia().data?.filter((m) => m.kind === "image" && m.status === "ready") ?? [];
  const writer = useTargets().data?.writer;
  const stop = React.useRef<AbortController | null>(null), enough = React.useRef<Design | null>(null);
  const [progress, setProgress] = React.useState<Progress | null>(null);
  const box = React.useRef<HTMLTextAreaElement>(null);
  React.useEffect(() => { try { sessionStorage.setItem(DRAFT, JSON.stringify({ wish, kind, format, language })); } catch { /* full */ } }, [wish, kind, format, language]);
  React.useEffect(() => () => stop.current?.abort(), []);

  const make = useMutation({
    mutationFn: async () => {
      stop.current = new AbortController();
      const list = photos.length ? photos : [...own.slice(0, 12).map(refOf), ...STOCK.map((p) => ({ stock: p.name }))].slice(0, 24);
      enough.current = null;
      setProgress(null);
      const d = await create({ kind, format, language, wish, photos: list, brand }, setProgress, stop.current.signal).catch((e) => { if (enough.current) return enough.current; throw e; });
      await studio.save(d, "");
      return d;
    },
    onSuccess: (d) => {
      q.setQueryData([...sk.pieces, d.id], d);
      void q.invalidateQueries({ queryKey: sk.pieces, exact: true });
      sessionStorage.removeItem(DRAFT);
      router.push(`/marketing/create?design=${d.id}`);
    },
    onError: (e) => { if (!stop.current?.signal.aborted) toast.error(errorMessage(e)); },
  });
  const pickKind = (k: Kind) => { setKind(k); setFormat(k === "video" ? "story" : format === "story" || format === "wide" ? "portrait" : format); };
  const take = (w: { kind: Kind; wish: string; language?: string }) => { pickKind(w.kind); setWish(w.wish); if (w.language) setLanguage(w.language); box.current?.focus(); };

  if (make.isPending) return <Working kind={kind} format={format} wish={wish} brand={brand} progress={progress} onEnough={() => { enough.current = progress!.design; stop.current?.abort(); }} onStop={() => { stop.current?.abort(); make.reset(); }} />;
  return (
    <Card className="overflow-hidden">
      <form className="p-5 sm:p-7" onSubmit={(e) => { e.preventDefault(); if (wish.trim().length > 2) make.mutate(); }}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-xl font-semibold tracking-tight sm:text-2xl">What do you want to post?</h2>
            <p className="mt-1 text-sm text-muted-foreground">Write it in your own words, in any language. The picture, the words and the text of the post are made for you.</p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={onBrand}><Palette /> Your brand{noLogo && <span className="size-1.5 rounded-full bg-warning" aria-label="no logo yet" />}</Button>
        </div>
        <Segmented aria-label="What to make" className="mt-5" value={kind} onChange={pickKind} options={(Object.keys(KIND) as Kind[]).map((k) => { const I = KIND_ICON[k]; return { value: k, label: KIND[k], icon: <I /> }; })} />
        <div className="mt-3 rounded-2xl border border-input bg-card shadow-xs transition focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/20">
          <textarea
            ref={box}
            value={wish}
            maxLength={2000}
            onChange={(e) => setWish(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) e.currentTarget.form?.requestSubmit(); }}
            aria-label="What do you want to post?"
            placeholder={kind === "video" ? "e.g. A 20 second reel about our turnkey villas in Mysuru, from ₹1,850 per sq ft, with a call to visit our site" : "e.g. Post for our new 3BHK villa in Mysuru, from ₹1,850 per sq ft, ready in 9 months. Ask people to visit."}
            className="block min-h-28 w-full resize-y bg-transparent px-4 pt-3.5 text-[15px] leading-relaxed outline-none placeholder:text-muted-foreground/70"
          />
          <div className="flex flex-wrap items-center gap-2 p-2.5">
            <Select aria-label="Language of the words" className="h-8 w-auto text-[13px]" value={language} onChange={(l) => setLanguage(l ?? usual)} options={languageOptions} />
            <Select aria-label="Shape" className="h-8 w-auto text-[13px]" value={format} onChange={(f) => setFormat((f as Format) ?? "portrait")} options={FORMATS.map((f) => ({ value: f.value, label: f.label }))} />
            <Button type="button" variant="outline" size="sm" onClick={() => setChoose(true)}>
              {photos.length ? <span className="flex -space-x-2">{photos.slice(0, 3).map((p, i) => <span key={i} className="size-5 overflow-hidden rounded-full border-2 border-card"><Thumb photo={p} /></span>)}</span> : <Images />}
              {photos.length ? `${photos.length} photo${photos.length > 1 ? "s" : ""}` : "Photos"}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setIdeas(true)} disabled={writer === false}><Lightbulb /> Ideas</Button>
            <Button type="submit" className="ml-auto max-sm:w-full" disabled={wish.trim().length < 3 || writer === false}><Sparkles /> Make it</Button>
          </div>
        </div>
        {writer === false && <Callout className="mt-3" tone="warning">Writing designs needs the Claude key of the server. An admin adds it once.</Callout>}
        {!wish && (
          <div className="mt-3 flex flex-wrap gap-2">
            {START.map((s) => { const I = KIND_ICON[s.kind]; return <button key={s.text} type="button" onClick={() => take(s)} className="flex items-center gap-1.5 rounded-full border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground transition hover:border-ring hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"><I className="size-3.5" /> {s.text}</button>; })}
          </div>
        )}
      </form>
      {choose && <PhotoDialog open many format={format} chosen={photos} onClose={() => setChoose(false)} onChoose={(p) => { setPhotos(p); setChoose(false); }} />}
      {ideas && <Ideas wish={wish} language={language} onClose={() => setIdeas(false)} onTake={(i) => { take(i); setIdeas(false); }} />}
    </Card>
  );
}

const WAIT: [number, string][] = [[0, "Reading your wish"], [8, "Looking for the strongest ideas"], [20, "Writing the words"]];
function Working({ kind, format, wish, brand, progress, onEnough, onStop }: { kind: Kind; format: Format; wish: string; brand: Brand; progress: Progress | null; onEnough: () => void; onStop: () => void }) {
  const [s, setS] = React.useState(0);
  React.useEffect(() => { const t = window.setInterval(() => setS((x) => x + 1), 1000); return () => window.clearInterval(t); }, []);
  const d = progress?.design, state = progress?.state ?? [], drawn = state.length > 0 && state.every((x) => x !== "start");
  const step = !d ? 0 : !drawn ? 1 : 2;
  return (
    <Card className="p-5 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 max-w-2xl flex-1 basis-72" role="status">
          <p className="text-xl font-semibold tracking-tight">{step === 0 ? WAIT.findLast((x) => s >= x[0])![1] : step === 1 ? "Designing" : "Looking at the result and improving it"}</p>
          <p className="mt-1 text-sm text-muted-foreground">{d?.understood ? <>Understood: {d.understood}</> : <span className="line-clamp-2">{wish}</span>}</p>
        </div>
        <div className="flex items-center gap-2">{drawn && <Button size="sm" onClick={onEnough}>Open it now</Button>}<Button variant="outline" size="sm" onClick={onStop}>Stop</Button></div>
      </div>
      <Sketches kind={kind} format={format} brand={brand} d={d ?? null} state={state} />
      <div className="mt-5 flex items-center gap-3 text-xs text-muted-foreground"><Steps at={step} /><span className="tabular ml-auto">{Math.floor(s / 60)}:{String(s % 60).padStart(2, "0")}</span></div>
      <p className="mt-2 text-xs text-muted-foreground">A good design takes two to five minutes. Keep this page open.</p>
    </Card>
  );
}
const Steps = ({ at }: { at: number }) => (
  <ol className="flex flex-wrap gap-x-4 gap-y-1">{["Idea and words", "Design", "Finish"].map((l, i) => <li key={l} aria-current={i === at ? "step" : undefined} className={cn("flex items-center gap-1.5", i === at && "font-medium text-foreground")}><span className={cn("size-2 rounded-full", i < at ? "bg-success" : i === at ? "animate-pulse bg-brand" : "bg-border")} />{l}</li>)}</ol>
);
/** The suggestions as they come into being. */
function Sketches({ kind, format, brand, d, state }: { kind: Kind; format: Format; brand: Brand; d: Design | null; state: Progress["state"] }) {
  const [w, h] = SIZE[format], pages = kind === "image" ? 3 : (d?.scenes.length ?? 5);
  const cell = (i: number) => (kind === "image" ? state[i] : state[0]) ?? "start";
  return (
    <div className={cn("mt-6 grid gap-4", kind !== "image" ? "grid-cols-3 sm:grid-cols-4 lg:grid-cols-6" : format === "wide" ? "sm:grid-cols-3" : "max-w-3xl grid-cols-3")}>
      {Array.from({ length: pages }, (_, i) => (
        <div key={i}>
          <div className="relative overflow-hidden rounded-xl bg-muted shadow-sm" style={{ aspectRatio: `${w} / ${h}` }}>
            {d && (cell(i) !== "start" || (kind !== "image" && d.scenes[i]?.art?.[format])) ? <Sketch d={d} i={i} kind={kind} brand={brand} /> : <div className="absolute inset-0 animate-pulse bg-gradient-to-br from-primary/20 to-transparent" style={{ animationDelay: `${i * 250}ms` }} />}
          </div>
          {kind === "image" && <p className="mt-1.5 truncate text-xs text-muted-foreground">{d ? (i ? d.others[i - 1]?.name : d.name) : `Idea ${i + 1}`}</p>}
        </div>
      ))}
    </div>
  );
}
function Sketch({ d, i, kind, brand }: { d: Design; i: number; kind: Kind; brand: Brand }) {
  const v = React.useMemo<Design>(() => (kind === "image" ? { ...d, ...(i ? d.others[i - 1] : {}), others: [] } : d), [d, i, kind]);
  const { assets, ready } = useAssets(v, brand.logo);
  return ready ? <div className="animate-in fade-in duration-500"><Stage design={v} index={kind === "image" ? 0 : i} assets={assets} brand={brand} px={360} /></div> : null;
}

function Ideas({ wish, language, onClose, onTake }: { wish: string; language: string; onClose: () => void; onTake: (i: { kind: Kind; wish: string }) => void }) {
  const [about] = React.useState(wish);
  const r = useQuery({ queryKey: ["studio-ideas", about], queryFn: () => studio.ideas({ kind: "image", format: "square", language, wish: about }), staleTime: Infinity, retry: 0 });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader><DialogTitle>Ideas for your next posts</DialogTitle><DialogDescription>Choose one, change what you like, then make it. Fill in what stands in [brackets].</DialogDescription></DialogHeader>
        {r.error ? <ErrorState compact error={r.error} onRetry={() => void r.refetch()} /> : (
          <div className="grid gap-3 sm:grid-cols-2">
            {r.data && !r.isFetching ? r.data.ideas.map((i) => { const I = KIND_ICON[i.kind]; return (
              <button key={i.title} type="button" onClick={() => onTake(i)} className="flex gap-3 rounded-xl border p-4 text-left transition hover:border-ring hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground"><I className="size-4" /></span>
                <span><span className="block text-sm font-semibold">{i.title}</span><span className="mt-0.5 block text-[13px] text-muted-foreground">{i.why}</span></span>
              </button>); }) : Array.from({ length: 8 }, (_, i) => <Skeleton key={i} className="h-20" />)}
          </div>
        )}
        {r.data && <DialogFooter><Button variant="outline" loading={r.isFetching} onClick={() => void r.refetch()}>Other ideas</Button></DialogFooter>}
      </DialogContent>
    </Dialog>
  );
}

// ── designs ──

function Pieces({ can }: { can: boolean }) {
  const list = usePieces();
  const [away, setAway] = React.useState<PieceRow | null>(null);
  const remove = useAct((id: string) => studio.deletePiece(id), { done: "Design deleted", then: () => setAway(null) });
  const copy = useAct(async (p: PieceRow) => { const [d, c] = await Promise.all([studio.piece(p.id), studio.cover(p.id, p.updated_at).then(base64, () => "")]); await studio.save({ ...d, id: newId(), title: `${p.name} (copy)`.slice(0, 80) }, c); }, { done: "Copied" });
  if (list.error) return <Card><ErrorState error={list.error} onRetry={() => void list.refetch()} /></Card>;
  return (
    <section aria-label="Your designs" className="space-y-3">
      <h2 className="text-base font-semibold tracking-tight">Your designs</h2>
      {list.isPending ? <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} className="aspect-[4/5] rounded-xl" />)}</div>
        : !list.data.length ? <Card><EmptyState icon={<Sparkles />} title="No designs yet" description="Your first one is a sentence away." /></Card>
        : <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">{list.data.map((p) => <Piece key={p.id} p={p} can={can} onCopy={() => copy.mutate(p)} onDelete={() => setAway(p)} />)}</div>}
      <ConfirmDialog open={!!away} onOpenChange={(o) => !o && setAway(null)} destructive title={`Delete "${away?.name}"?`} description="It cannot be brought back. What is already posted stays on the networks." confirmLabel="Delete" loading={remove.isPending} onConfirm={() => away && remove.mutate(away.id)} />
    </section>
  );
}
function Piece({ p, can, onCopy, onDelete }: { p: PieceRow; can: boolean; onCopy: () => void; onDelete: () => void }) {
  const router = useRouter();
  const url = useBlobUrl(["cover", p.id, p.updated_at], () => studio.cover(p.id, p.updated_at));
  const I = KIND_ICON[p.kind];
  return (
    <div className="group relative">
      <button type="button" onClick={() => router.push(`/marketing/create?design=${p.id}`)} className="block w-full rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background">
        <span className="relative flex aspect-[4/5] items-center justify-center overflow-hidden rounded-xl border bg-muted">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {url ? <img src={url} alt="" className="size-full object-contain transition duration-300 group-hover:scale-[1.02]" /> : <I className="size-6 text-muted-foreground" />}
        </span>
        <span className="mt-2 block truncate pr-8 text-sm font-medium">{p.name}</span>
        <span className="flex items-center gap-1 text-xs text-muted-foreground"><I className="size-3 shrink-0" aria-label={KIND[p.kind]} />{p.language} · {formatRelative(p.updated_at)}{p.posted > 0 && " · posted"}</span>
      </button>
      {can && (
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button size="icon-xs" variant="ghost" aria-label={`More for ${p.name}`} className="absolute bottom-3 right-0"><MoreHorizontal /></Button></DropdownMenuTrigger>
          <DropdownMenuContent align="end"><DropdownMenuItem onSelect={onCopy}><Copy /> Make a copy</DropdownMenuItem><DropdownMenuItem destructive onSelect={onDelete}><Trash2 /> Delete</DropdownMenuItem></DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  );
}

// ── posts ──

const STATE: Record<Post["status"], { label: string; variant: "neutral" | "info" | "success" | "danger" | "warning" }> = {
  waiting: { label: "Planned", variant: "info" }, posting: { label: "Being posted", variant: "warning" }, posted: { label: "Posted", variant: "success" }, failed: { label: "Not posted", variant: "danger" }, unsure: { label: "Please check", variant: "warning" },
};
const when = (iso: string) => new Date(iso).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

function Posts({ can }: { can: boolean }) {
  const all = usePosts().data ?? [];
  const [more, setMore] = React.useState(false);
  const [move, setMove] = React.useState<Post | null>(null);
  const [again, setAgain] = React.useState<Post | null>(null);
  const [away, setAway] = React.useState<Post | null>(null);
  const change = useAct((a: { id: string; at: string | null }) => studio.movePost(a.id, a.at), { done: "Saved", then: () => { setMove(null); setAgain(null); } });
  const cancel = useAct((id: string) => studio.stopPost(id), { done: "The post is cancelled", then: () => setAway(null) });
  if (!all.length) return null;
  const open = all.filter((p) => p.status !== "posted").sort((a, b) => a.due_at.localeCompare(b.due_at)), done = all.filter((p) => p.status === "posted");
  const shown = [...open, ...done].slice(0, more ? 300 : Math.max(5, open.length));
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><CalendarClock className="size-4" /> Posts</CardTitle></CardHeader>
      <CardContent className="divide-y">
        {shown.map((p) => { const I = CHANNEL_ICON[p.channel]; return (
          <div key={p.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 first:pt-0 last:pb-0">
            <I className="size-4 shrink-0 text-muted-foreground" aria-label={CHANNEL[p.channel]} />
            <span className="min-w-0 flex-1 basis-40"><span className="block truncate text-sm font-medium">{p.name ?? (p.title || p.caption.slice(0, 60) || "Post")}</span><span className="block text-xs text-muted-foreground">{when(p.posted_at ?? p.due_at)}{p.created_by && ` · ${p.created_by}`}</span></span>
            <Badge variant={STATE[p.status].variant} dot>{STATE[p.status].label}</Badge>
            {p.link && <Button asChild size="xs" variant="ghost"><a href={p.link} target="_blank" rel="noreferrer">Open <ArrowUpRight /></a></Button>}
            {can && p.status === "waiting" && <><Button size="xs" variant="outline" onClick={() => setMove(p)}>Change time</Button><Button size="xs" variant="ghost" onClick={() => setAway(p)}>Cancel</Button></>}
            {can && (p.status === "failed" || p.status === "unsure") && <><Button size="xs" variant="outline" onClick={() => setAgain(p)}>Post again</Button><Button size="xs" variant="ghost" onClick={() => setAway(p)}>Remove</Button></>}
            {p.error && <p className={cn("w-full pl-7 text-[13px]", p.status === "posted" || p.status === "waiting" ? "text-muted-foreground" : "text-danger-soft-foreground")}>{p.error}</p>}
          </div>); })}
        {all.length > shown.length && <Button variant="ghost" size="sm" className="mt-2 w-full" onClick={() => setMore(true)}>Show all {all.length}</Button>}
      </CardContent>
      {move && <MoveDialog p={move} busy={change.isPending} onClose={() => setMove(null)} onSave={(at) => change.mutate({ id: move.id, at })} />}
      <ConfirmDialog open={!!again} onOpenChange={(o) => !o && setAgain(null)} title={`Post on ${again ? CHANNEL[again.channel] : ""} once more?`} description={again?.status === "unsure" ? "Look on the network first. If the post is already there, it would appear twice." : "It goes out now and can be seen by everyone."} confirmLabel="Post now" loading={change.isPending} onConfirm={() => again && change.mutate({ id: again.id, at: null })} />
      <ConfirmDialog open={!!away} onOpenChange={(o) => !o && setAway(null)} destructive title={away?.status === "waiting" ? "Cancel this post?" : "Remove this post from the list?"} description="The design itself stays." confirmLabel={away?.status === "waiting" ? "Cancel the post" : "Remove"} loading={cancel.isPending} onConfirm={() => away && cancel.mutate(away.id)} />
    </Card>
  );
}
function MoveDialog({ p, busy, onClose, onSave }: { p: Post; busy: boolean; onClose: () => void; onSave: (at: string) => void }) {
  const [at, setAt] = React.useState(toLocalInput(p.due_at));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader><DialogTitle>When should it go out?</DialogTitle><DialogDescription>{CHANNEL[p.channel]}: {p.name ?? p.title}</DialogDescription></DialogHeader>
        <Input type="datetime-local" aria-label="Date and time" value={at} min={toLocalInput(new Date().toISOString())} onChange={(e) => setAt(e.target.value)} />
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!at} loading={busy} onClick={() => onSave(fromLocalInput(at)!)}>Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
