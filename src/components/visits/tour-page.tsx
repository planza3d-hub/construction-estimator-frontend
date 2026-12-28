"use client";
// What a customer opens from the link: a cover, then the home itself.
import * as React from "react";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Box, CalendarHeart, Clapperboard, Footprints, Heart, Info, LayoutGrid, Link2Off, Loader2, Maximize, MessageCircleQuestion, Minimize, MoreHorizontal, Phone, Play, Ruler, Share2, Users, Volume2, VolumeX, X } from "lucide-react";
import { toast } from "sonner";
import { ApiError, errorMessage } from "@/lib/api";
import { cn } from "@/lib/utils";
import { ErrorState } from "@/components/ui/states";
import { tour } from "@/lib/visits/api";
import { goodColour, onAccent, posterOf, roomsOf, waNumber } from "@/lib/visits/look";
import type { LiveWord, OpenHome, P3, Room, Tag } from "@/lib/visits/types";
import { dist } from "@/lib/visits/way";
import { AllRooms, Arrows, DoorButton, NamesAbove, PlanMap, Pinned, RoomStrip, Stage, TourBar, glass, piecesOf, sharpOf, useEngine } from "./viewer";
import { AskPanel, InfoPanel, VisitPanel } from "./visitor-panels";

export function TourPage() {
  const { key } = useParams<{ key: string }>();
  const q = useQuery({ queryKey: ["tour", key], queryFn: () => tour.open(key), refetchOnWindowFocus: false, refetchOnReconnect: false, staleTime: Infinity, retry: (n, e) => n < 2 && !(e instanceof ApiError && e.status === 404) });
  if (q.isPending) return <main className="grid h-dvh place-items-center bg-[#15181b] text-white"><Loader2 className="size-6 animate-spin" aria-label="Loading" /></main>;
  if (!q.data || !q.data.scans.length) return (
    <main className="grid h-dvh place-items-center bg-[#15181b] p-6 text-center text-white">
      {q.data ? <div className="space-y-2"><Box className="mx-auto size-8 opacity-70" /><h1 className="text-lg font-semibold">This home is still being prepared</h1><p className="max-w-sm text-sm text-white/75">Please open the link again a little later.</p></div>
        : q.error instanceof ApiError && q.error.status === 404 ? <div className="space-y-2"><Link2Off className="mx-auto size-8 opacity-70" /><h1 className="text-lg font-semibold">This visit is not open</h1><p className="max-w-sm text-sm text-white/75">The link may have ended. Please ask the company for a new one.</p></div>
        : <ErrorState error={q.error} onRetry={() => void q.refetch()} />}
    </main>
  );
  return <Visit key={q.data.scans.map((s) => s.result.v).join()} k={key} h={q.data} again={() => void q.refetch()} />;
}

type Panel = "about" | "ask" | "visit" | null;

function Visit({ k, h, again }: { k: string; h: OpenHome; again: () => void }) {
  const d = h.data, accent = goodColour(d.accent);
  const { rooms, named } = React.useMemo(() => roomsOf(h.scans, d.rooms), [h.scans, d.rooms]);
  const file = React.useCallback((scan: string, name: string, v: string) => tour.file(k, scan, name, v), [k]);
  const pieces = React.useMemo(() => piecesOf(h.scans, file), [h.scans, file]);
  const { setCanvas, engine, now, broken } = useEngine(pieces, rooms, d.start ?? null);
  const [begun, setBegun] = React.useState<"tour" | "walk" | null>(null);
  const [panel, setPanel] = React.useState<Panel>(null);
  const [film, setFilm] = React.useState(false);
  const [voice, setVoice] = React.useState(false);
  const [more, setMore] = React.useState(false);
  const [tag, setTag] = React.useState<Tag | null>(null);
  const [rule, setRule] = React.useState<{ a: P3; b?: P3 } | null | "wait">(null);
  const [liked, setLiked] = React.useState(() => new Set(h.notes.filter((n) => n.kind === "like").map((n) => n.room)));
  const box = React.useRef<HTMLDivElement>(null);
  const full = useFull();
  const inside = !!begun && now.ready;
  const room = rooms.find((r) => r.id === now.room) ?? null;
  const picture = (r: Room) => { const s = h.scans.find((x) => x.id === r.scan); return s && r.still ? file(s.id, r.still, s.result.v) : null; };
  const poster = posterOf(h);

  // step in as soon as both the visitor and the home are ready
  React.useEffect(() => { if (inside && begun === "tour") engine?.play(true); }, [inside, begun, engine]);
  useCount(k, inside && !h.own, now.room);
  const live = useGuest(k, inside && !h.own, engine);
  useVoice(voice && inside && !film, room);

  // measuring: two touches, then the length between them
  React.useEffect(() => {
    if (!engine) return;
    if (rule === null) { engine.picks(null); engine.rule(null, null); return; }
    engine.picks((p) => {
      if (!p) return void toast("Touch something solid, like a wall or a cupboard.");
      setRule((r) => (r && r !== "wait" && !r.b ? { a: r.a, b: p } : { a: p }));
    });
    engine.rule(rule !== "wait" ? rule.a : null, rule !== "wait" ? (rule.b ?? null) : null);
    return () => engine.picks(null);
  }, [engine, rule]);
  const length = rule && rule !== "wait" && rule.b ? dist(rule.a, rule.b) * (d.scale ?? 1) : null;

  const like = async (r: Room) => {
    const on = !liked.has(r.id);
    setLiked((s) => { const n = new Set(s); if (on) n.add(r.id); else n.delete(r.id); return n; });
    if (h.own) return;
    try { await tour.note(k, { kind: "like", room: r.id, text: r.name }); } catch (e) { toast.error(errorMessage(e)); }
  };
  const share = async () => {
    try { if (navigator.share) await navigator.share({ title: h.title, url: location.href }); else { await navigator.clipboard.writeText(location.href); toast.success("The link is copied. Send it to your family."); } } catch { /* closed again */ }
  };
  const mode = (m: "tour" | "walk" | "above") => { setFilm(false); if (m === "tour") engine?.play(true); else if (m === "walk") engine?.walk(); else engine?.above(); };
  const board = now.mode === "above" && !!engine?.real;
  const watch = () => { engine?.play(false); setFilm(true); setVoice(false); };
  const phone = d.contact?.phone, wa = d.contact?.whatsapp || d.contact?.phone;
  const scan = pieces[now.piece]?.scan ?? h.scans[0].id, res = h.scans.find((s) => s.id === scan)!.result;
  const hot = (d.tags ?? []).map((t) => ({ t, i: pieces.findIndex((p) => p.scan === t.scan && p.part === t.part) })).filter((x) => x.i >= 0);

  return (
    <div ref={box} className="relative h-dvh select-none overflow-hidden bg-[#15181b] text-white" style={{ "--accent-c": accent, "--on-accent": onAccent(accent) } as React.CSSProperties}>
      <Stage setCanvas={setCanvas} now={now} broken={broken} engine={engine} picking={rule !== null}>
        {inside && !film && hot.map(({ t, i }) => (
          <Pinned key={t.id} engine={engine} piece={i} at={t.at}>
            <button type="button" onClick={() => { setTag(t); engine?.spot(t.from); }} className="group flex items-center gap-2" aria-label={t.title}><span className="relative grid size-7 place-items-center"><span className="absolute inset-0 animate-ping rounded-full bg-[var(--accent-c)] opacity-40 motion-reduce:hidden" /><span className="size-4 rounded-full border-2 border-white bg-[var(--accent-c)] shadow-lg" /></span><span className="absolute left-8 whitespace-nowrap rounded-md bg-black/70 px-2 py-1 text-xs font-medium opacity-0 transition group-hover:opacity-100">{t.title}</span></button>
          </Pinned>
        ))}
        {inside && !film && named && <NamesAbove engine={engine} now={now} rooms={rooms} />}
        {live.point && <Pinned engine={engine} piece={pieces.findIndex((p) => p.scan === live.point!.scan && p.part === live.point!.part)} at={live.point.at} reach={30}><span className="relative grid size-12 place-items-center"><span className="absolute inset-0 animate-ping rounded-full bg-[#4aa8ff]/60" /><span className="size-5 rounded-full border-2 border-white bg-[#4aa8ff]" /></span></Pinned>}
        {rule && rule !== "wait" && <><Pinned engine={engine} piece={now.piece} at={rule.a} reach={30}><span className="block size-3 rounded-full border-2 border-black bg-[#f7ce51]" /></Pinned>
          {rule.b && <><Pinned engine={engine} piece={now.piece} at={rule.b} reach={30}><span className="block size-3 rounded-full border-2 border-black bg-[#f7ce51]" /></Pinned>
            <Pinned engine={engine} piece={now.piece} at={[(rule.a[0] + rule.b[0]) / 2, (rule.a[1] + rule.b[1]) / 2, (rule.a[2] + rule.b[2]) / 2]} reach={30}><span className="tabular block whitespace-nowrap rounded-full bg-[#f7ce51] px-3 py-1 text-sm font-semibold text-black shadow-lg">about {length!.toFixed(2)} m · {feet(length!)}</span></Pinned></>}</>}
      </Stage>

      {film && <Film src={file(scan, res.watch, res.v)} poster={file(scan, res.poster, res.v)} at={now.t} onClose={(t) => { setFilm(false); const i = pieces.findIndex((p, n) => p.scan === scan && engine && t <= engine.ways[n].to + 0.5); if (t > 0.5 && i >= 0) engine?.seek(i, t); }} />}

      {inside && !film && <AllRooms engine={engine} now={now} rooms={rooms} picture={(r) => sharpOf(pieces, r) ?? picture(r)} liked={liked} />}

      {inside && (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col p-3 max-sm:p-2 [&>*]:pointer-events-none [&_a]:pointer-events-auto [&_button]:pointer-events-auto [&_input]:pointer-events-auto [&_nav]:pointer-events-auto [&_svg[role=img]]:pointer-events-auto [&_video]:pointer-events-auto">
          {h.own && <p className="mx-auto mb-2 rounded-full bg-[#4aa8ff] px-4 py-1 text-xs font-semibold text-black">This is what your customer sees. Your visit is not counted.</p>}
          <header className="relative z-10 flex items-start gap-2">
            <Company h={h} />
            <div className="ml-auto flex items-center gap-1.5">
              {!film && <div className={cn("flex items-center gap-0.5 rounded-xl p-1", glass)}>
                <Tool icon={<Info />} label="About" on={panel === "about"} onClick={() => setPanel(panel === "about" ? null : "about")} />
                {!d.hide?.ask && <Tool icon={<MessageCircleQuestion />} label="Ask" on={panel === "ask"} onClick={() => { engine?.play(false); setPanel(panel === "ask" ? null : "ask"); }} />}
                {!d.hide?.measure && <Tool className="max-lg:hidden" icon={<Ruler />} label="Measure" on={rule !== null} onClick={() => { engine?.walk(); setRule(rule === null ? "wait" : null); }} />}
                {named && <Tool className="max-lg:hidden" icon={voice ? <Volume2 /> : <VolumeX />} label="Voice" on={voice} onClick={() => setVoice(!voice)} />}
                <Tool className="max-lg:hidden" icon={<Share2 />} label="Share" onClick={() => void share()} />
                <Tool className="max-lg:hidden" icon={full.on ? <Minimize /> : <Maximize />} label={full.on ? "Smaller" : "Full screen"} onClick={() => full.flip(box.current)} />
                <div className="relative lg:hidden">
                  <Tool icon={<MoreHorizontal />} label="More" on={more} onClick={() => setMore(!more)} />
                  {more && <div className="absolute right-0 top-full z-20 mt-2 w-44 overflow-hidden rounded-xl border border-white/15 bg-[#1b1f23] p-1 shadow-2xl" onClick={() => setMore(false)}>
                    {!d.hide?.measure && <Line icon={<Ruler />} label="Measure" onClick={() => { engine?.walk(); setRule(rule === null ? "wait" : null); }} />}
                    {named && <Line icon={voice ? <Volume2 /> : <VolumeX />} label={voice ? "Voice off" : "Voice on"} onClick={() => setVoice(!voice)} />}
                    <Line icon={<Share2 />} label="Share" onClick={() => void share()} />
                    {full.can && <Line icon={<Maximize />} label="Full screen" onClick={() => full.flip(box.current)} />}
                    {phone && <a href={`tel:${phone}`} className="flex h-10 items-center gap-3 rounded-lg px-3 text-sm hover:bg-white/10 [&_svg]:size-4"><Phone /> Call</a>}
                  </div>}
                </div>
              </div>}
              {!d.hide?.ask && <button type="button" onClick={() => setPanel("visit")} className="flex h-11 items-center gap-2 rounded-xl bg-[var(--accent-c)] px-4 text-sm font-semibold text-[var(--on-accent)] shadow-lg transition hover:brightness-110 max-sm:px-3"><CalendarHeart className="size-4.5" /><span className="max-sm:hidden">{h.purpose === "sale" ? "Visit in person" : "Meet us there"}</span><span className="sm:hidden">Visit</span></button>}
            </div>
          </header>

          {!film && <div className="mt-3 flex flex-col items-start gap-2">
            {room && named && !board && (
              <section key={room.id} aria-live="polite" className={cn("visit-in w-72 max-w-full rounded-2xl p-3.5 max-sm:w-60 max-sm:p-2.5", glass)}>
                <div className="flex items-start gap-2"><h2 className="min-w-0 flex-1 text-lg font-semibold leading-tight max-sm:text-base">{room.name}</h2>
                  <button type="button" aria-pressed={liked.has(room.id)} aria-label={liked.has(room.id) ? `You like the ${room.name}` : `I like the ${room.name}`} onClick={() => void like(room)} className="grid size-8 shrink-0 place-items-center rounded-full bg-white/12 transition hover:bg-white/25"><Heart className={cn("size-4 transition", liked.has(room.id) && "scale-110 fill-[#ff5b6e] text-[#ff5b6e]")} /></button></div>
                {room.note && <p className="mt-1 text-[13px] leading-snug text-white/80 max-sm:line-clamp-2 max-sm:text-xs">{room.note}</p>}
              </section>
            )}
            {live.on && <p className="flex items-center gap-2 rounded-xl bg-[#4aa8ff] px-3 py-2 text-sm font-medium text-black"><Users className="size-4" /> {live.by || "The company"} {live.follow ? "is showing you around" : "is here with you"} <button type="button" onClick={live.flip} className="rounded-md bg-black/15 px-2 py-0.5 text-xs font-semibold hover:bg-black/25">{live.follow ? "Look by myself" : "Follow"}</button></p>}
            {rule !== null && <p className={cn("flex items-center gap-2 rounded-xl px-3 py-2 text-sm", glass)}><Ruler className="size-4 text-[#f7ce51]" /> {rule === "wait" ? "Touch where to start" : !rule.b ? "Now touch where to end" : "Touch again for a new length"} <button type="button" onClick={() => setRule(null)} className="rounded-md bg-white/15 px-2 py-0.5 text-xs font-semibold hover:bg-white/30">Done</button></p>}
            {now.unseen && !engine?.real && rule === null && <p className={cn("visit-in rounded-xl px-3 py-2 text-xs text-white/85", glass)}>This side was not filmed. Turn back for the clear view.</p>}
          </div>}

          {!film && <div className="mt-auto flex items-end justify-between gap-3">
            <div className="shrink-0">{now.mode !== "tour" && !board && <Arrows engine={engine} className="max-sm:[&_button]:size-10" />}</div>
            <div className="mb-1 flex min-w-0 flex-col items-center gap-2"><DoorButton engine={engine} now={now} rooms={rooms} />
              {now.mode === "above" && !board && <p className={cn("rounded-full px-3 py-1.5 text-center text-xs", glass)}>Touch a place to stand there</p>}</div>
            {!board && <PlanMap engine={engine} now={now} rooms={named ? rooms : []} folded={typeof window !== "undefined" && (window.innerWidth < 640 || window.innerHeight < 500)} />}
          </div>}

          <footer className="mt-2 flex flex-col items-center gap-2">
            {!film && now.mode === "tour" && <TourBar engine={engine} now={now} rooms={rooms} className="max-w-3xl" />}
            <div className="flex max-w-full items-center gap-2 max-lg:flex-col-reverse [@media(max-height:500px)]:flex-row">
              <div role="group" aria-label="How to look" className={cn("flex shrink-0 gap-0.5 rounded-2xl p-1.5", glass)}>
                <Way icon={<Play />} label="Guided tour" on={!film && now.mode === "tour"} onClick={() => mode("tour")} />
                <Way icon={<Footprints />} label="Walk" on={!film && now.mode === "walk"} onClick={() => mode("walk")} />
                <Way icon={engine?.real ? <LayoutGrid /> : <Box />} label={engine?.real ? "All rooms" : "From above"} on={!film && now.mode === "above"} onClick={() => mode("above")} />
                {!d.hide?.film && <Way icon={<Clapperboard />} label="Video" on={film} onClick={watch} />}
              </div>
              {!film && <RoomStrip rooms={rooms} now={now} engine={engine} picture={picture} liked={liked} />}
            </div>
          </footer>
        </div>
      )}

      {!inside && <Cover h={h} poster={poster ? file(poster.scan, poster.file, poster.v) : ""} waiting={!!begun} loaded={now.loading} ready={now.ready} rooms={named ? rooms.length : 0} onGo={setBegun} />}

      {panel === "about" && <InfoPanel h={h} rooms={named ? rooms : []} liked={liked} picture={picture} onRoom={(id) => { engine?.room(id); setPanel(null); }} onClose={() => setPanel(null)} />}
      {panel === "ask" && <AskPanel k={k} h={h} room={room} here={() => engine?.here() ?? null} onSpot={(s) => { engine?.spot(s); setPanel(null); }} onSent={again} onClose={() => setPanel(null)} />}
      {panel === "visit" && <VisitPanel k={k} h={h} onClose={() => setPanel(null)} />}
      {tag && <div className="absolute inset-x-0 bottom-40 z-20 flex justify-center px-3"><div className={cn("visit-in w-full max-w-sm rounded-2xl p-4", glass, "bg-black/75")}><div className="flex items-start gap-2"><h2 className="flex-1 text-base font-semibold">{tag.title}</h2><button type="button" aria-label="Close" onClick={() => setTag(null)} className="rounded-md p-1 hover:bg-white/20"><X className="size-4" /></button></div>{tag.text && <p className="mt-1 text-sm leading-relaxed text-white/85">{tag.text}</p>}</div></div>}
      {inside && wa && !film && !panel && <a href={`https://wa.me/${waNumber(wa)}?text=${encodeURIComponent(`I am looking at ${h.title}${room && named ? `, ${room.name}` : ""}.`)}`} target="_blank" rel="noreferrer" className="sr-only focus:not-sr-only">WhatsApp</a>}
    </div>
  );
}

const feet = (m: number) => { const i = Math.round(m / 0.0254); return `${Math.floor(i / 12)}′ ${i % 12}″`; };

function Company({ h }: { h: OpenHome }) {
  const d = h.data;
  return (
    <div className={cn("flex h-13 min-w-0 items-center gap-3 rounded-xl px-3 max-sm:h-11", glass)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {d.logo && <img src={d.logo} alt="" className="h-8 w-auto max-w-20 rounded bg-white object-contain p-0.5 max-sm:h-7" />}
      <div className="min-w-0"><p className="truncate text-sm font-semibold leading-tight max-sm:max-w-28">{h.title}</p>{(d.place || d.company) && <p className="truncate text-xs text-white/75 max-sm:hidden">{d.place || d.company}</p>}</div>
    </div>
  );
}

function Tool({ icon, label, on, onClick, className }: { icon: React.ReactNode; label: string; on?: boolean; onClick: () => void; className?: string }) {
  return <button type="button" aria-pressed={on} onClick={onClick} className={cn("flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium transition [&_svg]:size-4", on ? "bg-white text-black" : "hover:bg-white/15", className)}>{icon}<span className="max-xl:sr-only lg:not-sr-only max-sm:sr-only">{label}</span></button>;
}
const Line = ({ icon, label, onClick }: { icon: React.ReactNode; label: string; onClick: () => void }) => <button type="button" onClick={onClick} className="flex h-10 w-full items-center gap-3 rounded-lg px-3 text-left text-sm hover:bg-white/10 [&_svg]:size-4">{icon} {label}</button>;
function Way({ icon, label, on, onClick }: { icon: React.ReactNode; label: string; on: boolean; onClick: () => void }) {
  return <button type="button" aria-pressed={on} onClick={onClick} className={cn("flex h-12 min-w-17 flex-col items-center justify-center gap-0.5 rounded-xl px-2.5 text-[11px] font-medium transition [&_svg]:size-4.5", on ? "bg-[var(--accent-c)] text-[var(--on-accent)]" : "hover:bg-white/15")}>{icon}{label}</button>;
}

/** The first thing one sees: the home, its name and the way in. */
function Cover({ h, poster, waiting, loaded, ready, rooms, onGo }: { h: OpenHome; poster: string; waiting: boolean; loaded: number | null; ready: boolean; rooms: number; onGo: (m: "tour" | "walk") => void }) {
  const d = h.data, k = ready ? 1 : (loaded ?? 1) * 0.95, first = h.for_name.trim().split(/\s+/)[0];
  return (
    <div className="absolute inset-0 z-20 overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={poster} alt="" className="visit-drift absolute inset-0 size-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-black/30" />
      <div className="relative flex h-full flex-col p-6 sm:p-10">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {d.logo && <img src={d.logo} alt="" className="h-11 w-auto max-w-32 rounded-lg bg-white object-contain p-1" />}
          <p className="text-sm font-semibold sm:text-base">{d.company}</p>
          {h.own && <span className="ml-auto rounded-full bg-[#4aa8ff] px-3 py-1 text-xs font-semibold text-black">Your preview, not counted</span>}
        </div>
        <div className="mt-auto max-w-3xl">
          {first && <p className="text-base text-white/85">Welcome, {first}</p>}
          <h1 className="mt-1 text-balance text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">{h.title}</h1>
          <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-base text-white/85 sm:text-lg">{d.place && <span>{d.place}</span>}{d.price && <span className="font-semibold text-[var(--accent-c)]">{d.price}</span>}{rooms > 1 && <span>{rooms} rooms to see</span>}</p>
          {!!d.facts?.length && <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3">{d.facts.slice(0, 5).map((f, i) => <div key={i}><dd className="text-xl font-semibold">{f.value}</dd><dt className="text-xs text-white/70">{f.label}</dt></div>)}</dl>}
          <div className="mt-7 flex flex-wrap items-center gap-3">
            {waiting ? <span className="flex h-13 items-center gap-3 rounded-full bg-white/15 px-7 text-base font-semibold backdrop-blur"><Loader2 className="size-5 animate-spin" /> Opening the door, {Math.round(k * 100)}%</span> : <>
              <button type="button" onClick={() => onGo("tour")} className="group flex h-13 items-center gap-3 rounded-full bg-[var(--accent-c)] px-7 text-base font-semibold text-[var(--on-accent)] transition hover:brightness-110"><Play className="size-5 fill-current" /> Show me around <ArrowRight className="size-5 transition group-hover:translate-x-1" /></button>
              <button type="button" onClick={() => onGo("walk")} className="flex h-13 items-center gap-3 rounded-full border border-white/50 bg-black/25 px-7 text-base font-semibold backdrop-blur transition hover:bg-white/20"><Footprints className="size-5" /> Walk by myself</button></>}
          </div>
          <div className="mt-6 h-1 max-w-md overflow-hidden rounded-full bg-white/20" role="progressbar" aria-label="The home is loading" aria-valuenow={Math.round(k * 100)}><div className="h-full rounded-full bg-white transition-[width] duration-500" style={{ width: `${k * 100}%` }} /></div>
          <p className="mt-2 text-xs text-white/70">{ready ? "The home is ready." : "The home is loading in the background."} Drag to look around, touch the floor to walk.</p>
        </div>
      </div>
    </div>
  );
}

function Film({ src, poster, at, onClose }: { src: string; poster: string; at: number; onClose: (t: number) => void }) {
  const v = React.useRef<HTMLVideoElement>(null);
  return (
    <div className="absolute inset-0 grid place-items-center bg-black">
      <video ref={v} src={src} poster={poster} controls autoPlay playsInline className="max-h-full max-w-full" onLoadedMetadata={(e) => { if (at > 1) e.currentTarget.currentTime = at; }} />
      <button type="button" onClick={() => onClose(v.current?.currentTime ?? 0)} className="absolute bottom-24 z-20 flex h-10 items-center gap-2 rounded-full bg-[var(--accent-c)] px-5 text-sm font-semibold text-[var(--on-accent)] max-sm:bottom-28"><Footprints className="size-4" /> Step in here</button>
    </div>
  );
}

function useFull() {
  const on = React.useSyncExternalStore((f) => { document.addEventListener("fullscreenchange", f); return () => document.removeEventListener("fullscreenchange", f); }, () => !!document.fullscreenElement, () => false);
  const can = React.useSyncExternalStore(() => () => {}, () => document.fullscreenEnabled, () => false);
  return { on, can, flip: (e: HTMLElement | null) => { if (document.fullscreenElement) void document.exitFullscreen(); else void e?.requestFullscreen?.().catch(() => {}); } };
}

/** Tells the company every few seconds which rooms are being looked at. */
function useCount(k: string, on: boolean, room: string | null) {
  const at = React.useRef(room);
  React.useEffect(() => { at.current = room; }, [room]);
  React.useEffect(() => {
    if (!on) return;
    const sitting = crypto.randomUUID?.() ?? "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16));
    const device = matchMedia("(pointer: coarse)").matches ? (Math.min(screen.width, screen.height) < 600 ? "Phone" : "Tablet") : "Computer";
    let rooms: Record<string, number> = {}, seconds = 0, n = 0;
    const send = () => { const b = { sitting, rooms, seconds, device }; rooms = {}; seconds = 0; tour.here(k, b).catch(() => {}); };
    send();
    const t = setInterval(() => {
      if (document.hidden) return;
      seconds++;
      if (at.current) rooms[at.current] = (rooms[at.current] ?? 0) + 1;
      if (++n % 10 === 0) send();
    }, 1000);
    return () => { clearInterval(t); if (seconds) send(); };
  }, [k, on]);
}

/** Walking together: this side follows the company, and shows where it is. */
function useGuest(k: string, on: boolean, engine: ReturnType<typeof useEngine>["engine"]) {
  const [s, set] = React.useState<{ on: boolean; by: string; point: LiveWord["point"] | null }>({ on: false, by: "", point: null });
  const [follow, setFollow] = React.useState(true);
  const yes = React.useRef(follow);
  React.useEffect(() => { yes.current = follow; }, [follow]);
  React.useEffect(() => {
    if (!on || !engine) return;
    const stop = new AbortController();
    let last = 0, told = "";
    void tour.hear(k, (w) => {
      if (w.bye) { last = 0; engine.follow(null); return set({ on: false, by: "", point: null }); }
      last = Date.now();
      set((o) => ({ on: true, by: w.by ?? o.by, point: w.point ?? (w.spot ? null : o.point) }));
      if (w.spot && yes.current) engine.follow(w.spot);
    }, stop.signal);
    const t = setInterval(() => {
      if (!last) return;
      // the company says something at least every few seconds
      if (Date.now() - last > 15_000) { last = 0; engine.follow(null); return set({ on: false, by: "", point: null }); }
      const spot = engine.here(), now = JSON.stringify(spot);
      if (now !== told) { told = now; tour.say(k, { spot }).catch(() => {}); }
    }, 800);
    return () => { stop.abort(); clearInterval(t); };
  }, [k, on, engine]);
  return { ...s, follow, flip: () => { if (follow) engine?.follow(null); setFollow(!follow); } };
}

/** Reads the words about a room aloud when one comes in. */
function useVoice(on: boolean, room: Room | null) {
  const words = room ? `${room.name}. ${room.note}` : "";
  React.useEffect(() => {
    if (!on || !words || !("speechSynthesis" in window)) return;
    const s = new SpeechSynthesisUtterance(words);
    const v = speechSynthesis.getVoices();
    s.voice = v.find((x) => x.lang === "en-IN") ?? v.find((x) => x.lang.startsWith("en")) ?? null;
    s.lang = s.voice?.lang ?? "en-IN";
    s.rate = 0.95;
    speechSynthesis.speak(s);
    return () => speechSynthesis.cancel();
  }, [on, words]);
}
