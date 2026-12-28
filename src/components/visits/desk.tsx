"use client";
// One property at the company: look at it, name the rooms, send links, answer.
import * as React from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Box, Check, Clapperboard, Eye, Footprints, LayoutGrid, Link2, Loader2, MapPinPlus, MousePointer2, Play, RefreshCw, Sparkles, Trash2, TriangleAlert, UploadCloud, Users } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { may, useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { tour, visits } from "@/lib/visits/api";
import { filmProblem, useBuilder, useHome, useLinks, useSend, useSending, useVisitsDo } from "@/lib/visits/hooks";
import { goodColour, onAccent, roomsOf } from "@/lib/visits/look";
import type { Home, HomeData, Link as LinkT, LiveWord, P3, Quality, Room, Scan, Spot } from "@/lib/visits/types";
import { AddFilm, FilmingGuide, QUALITIES, size } from "./add-film";
import { DetailsTab, LinksTab, QuestionsTab, RoomsTab, type Save } from "./desk-tabs";
import { AllRooms, Arrows, DoorButton, NamesAbove, PlanMap, Pinned, RoomStrip, Stage, TourBar, glass, piecesOf, sharpOf, useEngine } from "./viewer";

export function VisitDesk() {
  const { id } = useParams<{ id: string }>();
  const q = useHome(id);
  if (q.isPending) return <div className="space-y-4 p-6"><Skeleton className="h-10 w-72" /><Skeleton className="h-[65dvh] rounded-2xl" /></div>;
  if (!q.data) return <div className="p-6"><ErrorState error={q.error} onRetry={() => void q.refetch()} /></div>;
  return <Desk key={id} home={q.data} />;
}

type Tab = "rooms" | "details" | "links" | "questions";

/** Changes are kept here first and saved by themselves a moment later. */
function useDraft(home: Home, can: boolean) {
  const [d, setD] = React.useState({ title: home.title, purpose: home.purpose, project_id: home.project_id, data: home.data });
  const [state, setState] = React.useState<"saved" | "saving" | "failed">("saved");
  const wait = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const last = React.useRef(d);
  const q = useQueryClient();
  const send = React.useCallback(async () => {
    wait.current = null;
    const now = last.current;
    if (!now.title.trim()) return setState("failed");
    try { await visits.save(home.id, now); if (last.current === now) setState("saved"); void q.invalidateQueries({ queryKey: ["visits", "list"] }); } catch (e) { setState("failed"); toast.error(errorMessage(e)); }
  }, [home.id, q]);
  const change = React.useCallback((f: (o: typeof d) => typeof d) => {
    if (!can) return;
    const n = f(last.current);
    last.current = n;
    setD(n); setState("saving");
    if (wait.current) clearTimeout(wait.current);
    wait.current = setTimeout(() => void send(), 700);
  }, [can, send]);
  // leaving the page: what is still waiting goes out now
  React.useEffect(() => () => { if (wait.current) { clearTimeout(wait.current); void send(); } }, [send]);
  // rooms and words the machine filled in after building
  const filled = JSON.stringify([home.data.rooms?.map((r) => r.id), !!home.data.about]);
  const [had, setHad] = React.useState(filled);
  if (had !== filled) { setHad(filled); if (state === "saved") setD({ title: home.title, purpose: home.purpose, project_id: home.project_id, data: home.data }); }
  React.useEffect(() => { last.current = d; }, [d]);
  const data = React.useCallback((n: Partial<HomeData>) => change((o) => ({ ...o, data: { ...o.data, ...n } })), [change]);
  return { d, state, change, data, again: send };
}

function Desk({ home }: { home: Home }) {
  const { user } = useAuth();
  const can = may(user, "customer");
  const draft = useDraft(home, can), { d, data } = draft;
  const ready = React.useMemo(() => home.scans.filter((s) => s.result).map((s) => ({ id: s.id, result: s.result! })), [home.scans]);
  // the 3D view starts anew only when something was built
  const version = ready.map((s) => `${s.id}${s.result.v}`).join();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const scans = React.useMemo(() => ready, [version]);
  const [tab, setTab] = React.useState<Tab>("rooms");
  const [film, setFilm] = React.useState(false);
  const links = useLinks(home.id, can && ready.length > 0);
  const open = links.data?.notes.filter((n) => !n.done && n.kind !== "like").length ?? 0;
  const [host, setHost] = React.useState<LinkT | null>(null);
  const work = home.scans.filter((s) => s.state !== "ready");
  const accent = goodColour(d.data.accent);
  return (
    <div className="flex min-h-full flex-col xl:h-[calc(100dvh-var(--top,3.5rem))]" style={{ "--accent-c": accent, "--on-accent": onAccent(accent) } as React.CSSProperties}>
      <header className="flex flex-wrap items-center gap-3 border-b px-4 py-3 sm:px-6">
        <Button asChild variant="ghost" size="icon-sm" aria-label="All properties"><Link href="/visits"><ArrowLeft /></Link></Button>
        <div className="min-w-0 flex-1"><h1 className="truncate text-lg font-semibold tracking-tight">{d.title || "Property"}</h1>
          <p className="text-xs text-muted-foreground">{draft.state === "saving" ? "Saving" : draft.state === "failed" ? <button type="button" className="font-semibold text-danger underline" onClick={() => void draft.again()}>{d.title.trim() ? "Not saved. Try again" : "It needs a name to be saved"}</button> : "All changes are saved"}</p></div>
        {can && <Button variant="outline" onClick={() => setFilm(true)}><Clapperboard /> Add a video</Button>}
        {ready.length > 0 && <Button asChild variant="outline"><a href={`/visit/${home.own_key}`} target="_blank" rel="noreferrer"><Eye /> See it as a customer</a></Button>}
        {can && ready.length > 0 && <Button onClick={() => setTab("links")}><Link2 /> Send a link</Button>}
      </header>
      {work.length > 0 && <div className="space-y-3 px-4 pt-4 sm:px-6">{work.map((s) => <Work key={s.id} s={s} can={can} alone={!ready.length} />)}</div>}
      {!home.scans.length && <div className="p-6"><div className="rounded-3xl bg-[#14181c] p-10 text-center text-white"><h2 className="text-2xl font-semibold">Add the video of this home</h2><p className="mt-2 text-sm text-white/80">Then we turn it into a place to walk through.</p>{can && <Button size="lg" className="mt-6" onClick={() => setFilm(true)}><UploadCloud /> Upload a video</Button>}</div></div>}
      {ready.length > 0 ? (
        <div className="grid min-h-0 flex-1 gap-0 xl:grid-cols-[minmax(0,1fr)_26rem]">
          <Room3D key={version} home={home} scans={scans} data={d.data} can={can} tab={tab} setTab={setTab} open={open} save={data} draft={draft} links={links.data} host={host} setHost={setHost} />
        </div>
      ) : home.scans.length > 0 && <section className="space-y-5 px-4 py-8 sm:px-6" aria-label="How to film a home"><h2 className="text-lg font-semibold tracking-tight">For the next video</h2><FilmingGuide /></section>}
      {film && <AddFilm open home={home.id} onClose={() => setFilm(false)} />}
    </div>
  );
}

const STEPS = [["Getting the video", 0], ["Choosing the sharpest pictures", 0.02], ["Finding the way that was walked", 0.1], ["Building the home in 3D", 0.35], ["Bringing everything back", 0.95]] as const;

/** A film on its way: upload, waiting, building, or what went wrong. */
function Work({ s, can, alone }: { s: Scan; can: boolean; alone: boolean }) {
  const sending = useSending().get(s.id), send = useSend(), builder = useBuilder();
  const [drop, setDrop] = React.useState(false);
  const del = useVisitsDo(visits.removeScan, { done: "Video deleted", then: () => setDrop(false) });
  const again = useVisitsDo((q: Quality) => visits.startScan(s.id, q));
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => { const t = setInterval(() => setNow(Date.now()), 5000); return () => clearInterval(t); }, []);
  const goOn = (f?: File) => {
    if (!f) return;
    const p = filmProblem(f);
    if (p) return void toast.error(p);
    if (f.size !== s.size) return void toast.error("This is not the same video. Please choose the one you started with, or delete this upload.");
    void send(f, { id: s.id, piece: 16 * 1024 * 1024 }, s.got);
  };
  const up = s.state === "uploading", k = up ? (sending ? sending.sent : s.got) / s.size : s.progress;
  const gone = s.started_at ? (now - new Date(s.started_at).getTime()) / 1000 : 0, left = s.state === "working" && k > 0.36 && gone > 60 ? (gone * (1 - k)) / k : 0;
  const files = <input type="file" accept="video/*,.mkv" className="sr-only" onChange={(e) => goOn(e.target.files?.[0])} />;
  return (
    <section aria-live="polite" className={cn("overflow-hidden rounded-3xl bg-[#14181c] text-white", alone ? "p-6 sm:p-10" : "p-5")}>
      <div className="flex flex-wrap items-start gap-4">
        <div className="min-w-0 flex-1">
          <h2 className={cn("font-semibold tracking-tight", alone ? "text-2xl sm:text-3xl" : "text-base")}>{up ? (sending && !sending.error ? "Uploading the video" : "The upload is not finished") : s.state === "waiting" ? "Waiting for its turn" : s.state === "failed" ? "This video did not work" : s.result ? "Building it again" : "Building the home"}</h2>
          <p className="mt-1 text-sm text-white/75">{s.name}, {size(s.size)}{s.state === "working" && left > 0 ? `. About ${Math.max(1, Math.round(left / 60))} more minutes` : ""}{s.result ? ". The home below stays as it is until then." : ""}</p>
        </div>
        {can && s.state === "failed" && <Button onClick={() => again.mutate(s.quality)} loading={again.isPending}><RefreshCw /> Try again</Button>}
        {can && up && sending && !sending.error && <Button variant="secondary" onClick={sending.stop}>Pause</Button>}
        {can && up && (!sending || sending.error) && <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg bg-brand px-4 text-sm font-semibold text-brand-foreground"><UploadCloud className="size-4" /> Go on with the upload{files}</label>}
        {can && !s.result && !(sending && !sending.error) && <Button variant="ghost" size="icon" aria-label="Delete this video" className="text-white hover:bg-white/15" onClick={() => setDrop(true)}><Trash2 /></Button>}
      </div>
      {s.state === "failed" ? <p className="mt-4 flex gap-3 rounded-xl bg-white/10 p-4 text-sm leading-relaxed"><TriangleAlert className="size-5 shrink-0 text-brand" /> {s.message}</p> : (
        <><div className="mt-5 h-2 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-label="Progress" aria-valuenow={Math.round(k * 100)}><div className="h-full rounded-full bg-brand transition-[width] duration-1000" style={{ width: `${Math.max(1, k * 100)}%` }} /></div>
          {s.state === "working" ? <ol className="mt-5 grid gap-3 sm:grid-cols-5">{STEPS.map(([n, from], i) => { const to = STEPS[i + 1]?.[1] ?? 1, done = k >= to, on = !done && k >= from; return <li key={n} className={cn("flex items-start gap-2 text-[13px] leading-snug", done ? "text-white/70" : on ? "font-semibold" : "text-white/50")}>{done ? <Check className="mt-0.5 size-4 shrink-0 text-brand" /> : on ? <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin text-brand" /> : <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-white/40" />}{on && s.step ? s.step : n}</li>; })}</ol>
            : <p className="mt-3 text-sm text-white/80">{up ? (sending?.error ?? (sending ? `${Math.round(k * 100)}%. You can go on working here; just keep this browser open.` : "Choose the same video again. What has arrived is kept.")) : builder && !builder.on ? "The building computer is not on. It starts by itself as soon as it is." : "It starts as soon as the building computer is free."}</p>}
          {s.state === "working" && alone && <p className="mt-6 text-sm text-white/75">You can close this page. The home is here when you come back.</p>}</>)}
      <ConfirmDialog open={drop} onOpenChange={setDrop} title="Delete this video?" description="It stops being built, and the video is deleted here. Your own file stays." confirmLabel="Delete" destructive loading={del.isPending} onConfirm={() => del.mutate(s.id)} />
    </section>
  );
}

/** The company leads a customer: every move goes over, and theirs comes back. */
function useHost(link: LinkT | null, engine: ReturnType<typeof useEngine>["engine"]) {
  const [s, set] = React.useState<{ link: string; there: boolean; guest: Spot | null }>({ link: "", there: false, guest: null });
  const [behind, setBehind] = React.useState(false);
  const follow = React.useRef(false);
  React.useEffect(() => { follow.current = behind; }, [behind]);
  const id = link?.id;
  React.useEffect(() => {
    if (!id || !engine) return;
    const stop = new AbortController();
    let told = "", at = 0;
    void visits.hear(id, (w: LiveWord) => {
      if (w.left) return set({ link: id, there: false, guest: null });
      set((o) => ({ link: id, there: true, guest: w.spot ?? (o.link === id ? o.guest : null) }));
      if (w.came) told = "";
      if (w.spot && follow.current) engine.follow(w.spot);
    }, stop.signal);
    const t = setInterval(() => {
      const spot = engine.here(), now = JSON.stringify(spot);
      if (follow.current ? Date.now() - at < 5000 : now === told && Date.now() - at < 5000) return;
      told = now; at = Date.now();
      visits.say(id, follow.current ? { look: "guest" } : { spot }).then((r) => set((o) => (o.link === id && o.there === r.there ? o : { link: id, there: r.there, guest: o.link === id ? o.guest : null })), () => {});
    }, 250);
    return () => { stop.abort(); clearInterval(t); engine.follow(null); visits.say(id, { bye: true }).catch(() => {}); };
  }, [id, engine]);
  const mine = s.link === id ? s : { there: false, guest: null };
  return { there: mine.there, guest: mine.guest, behind, setBehind: (v: boolean) => { if (!v) engine?.follow(null); setBehind(v); } };
}

function Room3D({ home, scans, data, can, tab, setTab, open, save, draft, links, host, setHost }: {
  home: Home; scans: { id: string; result: NonNullable<Scan["result"]> }[]; data: HomeData; can: boolean; tab: Tab; setTab: (t: Tab) => void; open: number; save: Save;
  draft: ReturnType<typeof useDraft>; links?: { links: LinkT[]; notes: import("@/lib/visits/types").OfficeNote[] }; host: LinkT | null; setHost: (l: LinkT | null) => void;
}) {
  const { rooms, named } = React.useMemo(() => roomsOf(scans, data.rooms), [scans, data.rooms]);
  const file = React.useCallback((scan: string, name: string, v: string) => tour.file(home.own_key, scan, name, v), [home.own_key]);
  const pieces = React.useMemo(() => piecesOf(scans, file), [scans, file]);
  const { setCanvas, engine, now, broken } = useEngine(pieces, rooms, data.start ?? null);
  const live = useHost(host, engine);
  // what a touch on the picture is for, besides walking
  const [pick, setPick] = React.useState<{ words: string; got: (p: P3) => void } | null>(null);
  React.useEffect(() => {
    if (!engine) return;
    engine.picks(pick ? (p) => (p ? pick.got(p) : void toast("Touch something solid, like a wall or a cupboard.")) : null);
    return () => engine.picks(null);
  }, [engine, pick]);
  const picture = (r: Room) => { const s = scans.find((x) => x.id === r.scan); return s && r.still ? file(s.id, r.still, s.result.v) : null; };
  const board = now.mode === "above" && !!engine?.real;
  const point = () => setPick(pick ? null : { words: "Touch something to show it to your customer", got: (at) => { const h = engine!.here(); void visits.say(host!.id, { point: { scan: h.scan, part: h.part, at } }); setPick(null); } });
  return (
    <>
      <div className="relative m-3 min-h-[28rem] overflow-hidden rounded-2xl text-white max-xl:h-[70dvh] sm:m-4 xl:mr-0 xl:min-h-0">
        <Stage setCanvas={setCanvas} now={now} broken={broken} engine={engine} picking={!!pick}>
          {(data.tags ?? []).map((t) => { const i = pieces.findIndex((p) => p.scan === t.scan && p.part === t.part); return i >= 0 && <Pinned key={t.id} engine={engine} piece={i} at={t.at}><span title={t.title} className="block size-4 rounded-full border-2 border-white bg-[var(--accent-c)] shadow-lg" /></Pinned>; })}
          {named && <NamesAbove engine={engine} now={now} rooms={rooms} />}
        </Stage>
        {!now.ready && !now.error && <div className="absolute inset-0 grid place-items-center text-sm text-white/85"><span className="flex items-center gap-2"><Loader2 className="size-4 animate-spin" /> Opening the home, {Math.round((now.loading ?? 1) * 95)}%</span></div>}
        {now.ready && <AllRooms engine={engine} now={now} rooms={rooms} picture={(r) => sharpOf(pieces, r) ?? picture(r)} />}
        {now.ready && (
          <div className="pointer-events-none absolute inset-0 z-10 flex flex-col p-3 [&_button]:pointer-events-auto [&_input]:pointer-events-auto [&_nav]:pointer-events-auto [&_svg[role=img]]:pointer-events-auto">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div role="group" aria-label="How to look" className={cn("flex gap-0.5 rounded-xl p-1 [&_svg]:size-4", glass)}>
                {([["tour", "Guided tour", <Play key="p" />], ["walk", "Walk", <Footprints key="f" />], ["above", engine?.real ? "All rooms" : "From above", engine?.real ? <LayoutGrid key="b" /> : <Box key="b" />]] as const).map(([m, l, icon]) => <button key={m} type="button" aria-pressed={now.mode === m} onClick={() => (m === "tour" ? engine?.play(true) : m === "walk" ? engine?.walk() : engine?.above())} className={cn("flex h-9 items-center gap-2 rounded-lg px-3 text-[13px] font-medium transition", now.mode === m ? "bg-[var(--accent-c)] text-[var(--on-accent)]" : "hover:bg-white/15")}>{icon}<span className="max-sm:sr-only">{l}</span></button>)}
              </div>
              {pick && <p className="flex items-center gap-2 rounded-xl bg-[var(--accent-c)] px-3 py-2 text-sm font-medium text-[var(--on-accent)]"><MapPinPlus className="size-4" /> {pick.words} <button type="button" onClick={() => setPick(null)} className="rounded-md bg-black/15 px-2 py-0.5 text-xs font-semibold">Cancel</button></p>}
              {host && !pick && <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#4aa8ff] px-3 py-2 text-sm font-medium text-black"><Users className="size-4" /> {live.there ? `${host.for_name} walks with you` : `Waiting for ${host.for_name} to open the link`}
                {live.there && <><button type="button" onClick={() => live.setBehind(!live.behind)} className="rounded-md bg-black/15 px-2 py-1 text-xs font-semibold hover:bg-black/25">{live.behind ? "Lead the way" : "Follow them"}</button><button type="button" onClick={point} className="flex items-center gap-1 rounded-md bg-black/15 px-2 py-1 text-xs font-semibold hover:bg-black/25"><MousePointer2 className="size-3.5" /> Point at something</button></>}
                <button type="button" onClick={() => setHost(null)} className="rounded-md bg-black/80 px-2 py-1 text-xs font-semibold text-white hover:bg-black">End</button></div>}
            </div>
            <div className="mt-auto flex items-end justify-between gap-3">
              <div>{now.mode !== "tour" && !board && <Arrows engine={engine} />}</div>
              <DoorButton engine={engine} now={now} rooms={rooms} />
              {!board && <PlanMap engine={engine} now={now} rooms={named ? rooms : []} guest={live.guest} />}
            </div>
            <div className="mt-2 flex flex-col items-center gap-2">{now.mode === "tour" && <TourBar engine={engine} now={now} rooms={rooms} className="max-w-3xl" />}<RoomStrip rooms={rooms} now={now} engine={engine} picture={picture} /></div>
          </div>
        )}
      </div>
      <aside className="flex min-h-0 flex-col p-3 sm:p-4">
        <Segmented aria-label="Part" value={tab} onChange={setTab} className="mb-4 w-full [&>button]:flex-1 [&>button]:justify-center" options={[{ value: "rooms", label: "Rooms" }, { value: "details", label: "Details" }, ...(can ? [{ value: "links" as const, label: "Links" }, { value: "questions" as const, label: open ? <>Questions <Badge variant="primary" className="px-1.5">{open}</Badge></> : "Questions" }] : [])]} />
        <div className="min-h-0 flex-1 overflow-y-auto pb-6 xl:pr-1">
          <fieldset disabled={!can} className="min-w-0">
            {tab === "rooms" && <RoomsTab home={home} scans={scans} data={data} rooms={named ? rooms : []} engine={engine} now={now} save={save} picture={picture} pick={pick} setPick={setPick} />}
            {tab === "details" && <><DetailsTab draft={draft} engine={engine} pick={pick} setPick={setPick} /><Films scans={home.scans} can={can} /></>}
          </fieldset>
          {tab === "links" && can && <LinksTab home={home} links={links?.links} rooms={rooms} host={host} onHost={setHost} />}
          {tab === "questions" && can && <QuestionsTab notes={links?.notes} rooms={rooms} onSpot={(s) => engine?.spot(s)} />}
        </div>
      </aside>
    </>
  );
}

/** The videos behind this home; each can be built again in another quality. */
function Films({ scans, can }: { scans: Scan[]; can: boolean }) {
  const again = useVisitsDo(({ id, q }: { id: string; q: Quality }) => visits.startScan(id, q), { done: "It is built again. The old one stays until then." });
  const [drop, setDrop] = React.useState<Scan | null>(null);
  const del = useVisitsDo(visits.removeScan, { done: "Video deleted", then: () => setDrop(null) });
  const list = scans.filter((s) => s.state === "ready");
  return (
    <section className="mt-8 space-y-3 border-t pt-6"><h3 className="flex items-center gap-2 text-sm font-semibold"><Clapperboard className="size-4" /> Videos</h3>
      <ul className="space-y-3">{list.map((s) => <li key={s.id} className="rounded-xl bg-muted p-3 text-sm"><p className="truncate font-medium">{s.name}</p><p className="mt-0.5 text-xs text-muted-foreground">{size(s.size)}, {QUALITIES.find((q) => q.value === s.quality)!.label}. {s.result && `${s.result.placed} of ${s.result.pictures} pictures used`}{s.result && s.result.parts.length > 1 ? `, in ${s.result.parts.length} parts` : ""}</p>
        {s.message && <p className="mt-1 text-xs text-danger">The last try did not work, so this one stays. {s.message}</p>}
        {can && <div className="mt-2 flex flex-wrap gap-2">{QUALITIES.filter((q) => q.value !== s.quality).map((q) => <Button key={q.value} type="button" size="xs" variant="outline" disabled={again.isPending} onClick={() => again.mutate({ id: s.id, q: q.value })}><Sparkles /> Build as {q.label}</Button>)}<Button type="button" size="xs" variant="ghost" onClick={() => setDrop(s)}><Trash2 /> Delete</Button></div>}</li>)}</ul>
      <ConfirmDialog open={!!drop} onOpenChange={(o) => !o && setDrop(null)} title="Delete this video?" description="Its part of the 3D home is deleted too. Your own file stays." confirmLabel="Delete" destructive loading={del.isPending} onConfirm={() => del.mutate(drop!.id)} /></section>
  );
}
