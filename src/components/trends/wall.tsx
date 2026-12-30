"use client";
// The wall of real photos: as many as there are, in columns, narrowed down by
// kind, colour, material, style, country or words.
import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Loader2, Pipette, Search, X } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useLooks } from "@/hooks/trends";
import { cn } from "@/lib/utils";
import { COUNTRIES } from "@/lib/trends/countries";
import { kindName, placeName, savedId, SWATCHES, type Look, type LookAsk, type LookPage, type RoomInfo } from "@/lib/trends/looks";
import { Save } from "./bits";

/** Photos whose site did not answer; they are left out everywhere. */
const gone = new Set<string>();
const told = new Set<() => void>();
let version = 0;
export function markGone(id: string) {
  gone.add(id);
  version++;
  told.forEach((f) => f());
}
const listen = (f: () => void) => (told.add(f), () => void told.delete(f));
export function useThere(list: Look[]): Look[] {
  const v = React.useSyncExternalStore(listen, () => version, () => 0);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the version stands for the set
  return React.useMemo(() => list.filter((l) => !gone.has(l.id)), [list, v]);
}

/** A picture on its own site: nothing is copied, and that site is not told where it is shown. */
export function Shot({ look, large, eager, className, onLoad }: { look: Look; large?: boolean; eager?: boolean; className?: string; onLoad?: () => void }) {
  const [there, setThere] = React.useState(false);
  return (
    // eslint-disable-next-line @next/next/no-img-element -- shown from the site it belongs to
    <img
      src={large ? look.src : look.small}
      alt={look.title}
      loading={eager ? "eager" : "lazy"}
      fetchPriority={eager ? "high" : undefined}
      decoding="async"
      draggable={false}
      referrerPolicy="no-referrer"
      ref={(i) => { if (i?.complete && i.naturalWidth) setThere(true); }}
      onLoad={() => { setThere(true); onLoad?.(); }}
      onError={(e) => {
        const i = e.currentTarget;
        // the large one may be missing while the small one is there
        if (large && i.src !== look.small) i.src = look.small;
        else markGone(look.id);
      }}
      className={cn("size-full object-cover transition-opacity duration-500", there ? "opacity-100" : "opacity-0", className)}
    />
  );
}

export interface LookActs {
  openLook: (l: Look) => void;
  useLook?: (l: Look) => void;
  saved: string[];
  toggle: (id: string) => void;
}

const LookCard = React.memo(function LookCard({ look, acts, on }: { look: Look; acts: LookActs; on: boolean }) {
  return (
    <article className="group relative mb-3 sm:mb-4 [content-visibility:auto]" style={{ containIntrinsicSize: `auto ${Math.round((300 * look.h) / look.w) + 44}px` }}>
      <div className="relative overflow-hidden rounded-2xl" style={{ aspectRatio: `${look.w} / ${look.h}`, background: look.colours[0]?.[0] ?? "var(--muted)" }}>
        <button type="button" onClick={() => acts.openLook(look)} aria-label={`Open ${look.title}`} className="absolute inset-0 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white">
          <Shot look={look} className="transition-[opacity,transform] duration-700 ease-out group-hover:scale-[1.04]" />
          <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent via-40% to-black/25 opacity-0 transition-opacity duration-300 group-focus-within:opacity-100 group-hover:opacity-100" />
        </button>
        <Save on={on} toggle={() => acts.toggle(savedId(look.id))} name={look.title} className={cn("absolute right-2.5 top-2.5", !on && "sm:opacity-0 sm:group-focus-within:opacity-100 sm:group-hover:opacity-100")} />
        <span className="pointer-events-none absolute inset-x-2.5 bottom-2.5 hidden items-center justify-between gap-2 opacity-0 transition duration-300 group-focus-within:opacity-100 group-hover:opacity-100 sm:flex">
          <span aria-hidden className="flex h-6 w-24 overflow-hidden rounded-full ring-2 ring-white/90">{look.colours.slice(0, 5).map(([c, n], i) => <span key={i} style={{ background: c, flexGrow: Math.max(8, n) }} />)}</span>
          {acts.useLook && <button type="button" onClick={() => acts.useLook!(look)} className="pointer-events-auto flex h-9 items-center gap-1 rounded-full bg-brand px-3.5 text-[13px] font-semibold text-brand-foreground transition hover:brightness-95 focus-visible:outline-2 focus-visible:outline-white">Use this <ArrowRight className="size-3.5" /></button>}
        </span>
      </div>
      <div className="px-1 pt-2 text-[13px] leading-snug">
        <p className="line-clamp-1 font-medium">{look.title}</p>
        <a href={look.link} target="_blank" rel="noreferrer" className="block truncate text-xs text-muted-foreground hover:text-foreground hover:underline">{look.source}</a>
      </div>
    </article>
  );
});

/** Columns of about the same height; every photo goes to the shortest one, so nothing jumps when more arrive. */
export function Masonry({ list, acts, wide = 290, even }: { list: Look[]; acts: LookActs; wide?: number; /** Ends all columns at the same height; there is more to come. */ even?: boolean }) {
  const box = React.useRef<HTMLDivElement>(null);
  const [n, setN] = React.useState(0);
  React.useLayoutEffect(() => {
    const el = box.current!;
    const measure = () => setN(Math.max(2, Math.min(6, Math.round(el.clientWidth / wide))));
    measure();
    const o = new ResizeObserver(measure);
    o.observe(el);
    return () => o.disconnect();
  }, [wide]);
  const columns = React.useMemo(() => {
    const cols = Array.from({ length: n }, () => ({ h: 0, list: [] as Look[] }));
    for (const l of n ? list : []) {
      const c = cols.reduce((a, b) => (b.h < a.h - 0.01 ? b : a));
      c.list.push(l);
      c.h += l.h / l.w + 0.18;
    }
    return cols;
  }, [list, n]);
  const [low, setLow] = React.useState<number>();
  React.useLayoutEffect(() => {
    const cols = [...box.current!.children] as HTMLElement[];
    if (!even || !cols.length) return;
    const measure = () => setLow(Math.min(...cols.map((c) => c.offsetHeight)));
    const o = new ResizeObserver(measure);
    cols.forEach((c) => o.observe(c));
    return () => o.disconnect();
  }, [even, columns]);
  return (
    <div ref={box} className={cn("flex min-h-40 items-start gap-3 sm:gap-4", even && "overflow-hidden [mask-image:linear-gradient(#000_calc(100%-9rem),transparent)]")} style={even && low ? { maxHeight: low } : undefined}>
      {columns.map((c, i) => <div key={i} className="min-w-0 flex-1">{c.list.map((l) => <LookCard key={l.id} look={l} acts={acts} on={acts.saved.includes(savedId(l.id))} />)}</div>)}
    </div>
  );
}

function Waiting() {
  return (
    <div role="status" aria-label="Loading photos" className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-5">
      {[64, 44, 56, 72, 48, 52, 68, 46, 60, 50].map((h, i) => <Skeleton key={i} className="rounded-2xl" style={{ height: `${h * 4}px` }} />)}
    </div>
  );
}

const chip = "flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-4 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring";

function Pick({ label, value, set, list }: { label: string; value?: string; set: (v?: string) => void; list: { id: string; name: string; count: number }[] }) {
  if (!list.length && !value) return null;
  return (
    <select aria-label={label} value={value ?? ""} onChange={(e) => set(e.currentTarget.value || undefined)} className={cn(chip, "max-w-48 appearance-auto px-3", value ? "border-foreground bg-accent" : "bg-card")}>
      <option value="">{label}</option>
      {value && !list.some((t) => t.id === value) && <option value={value}>{value}</option>}
      {list.map((t) => <option key={t.id} value={t.id}>{t.name} ({t.count})</option>)}
    </select>
  );
}

export type Filter = Pick2<LookAsk, "topic" | "country" | "colour" | "q">;
type Pick2<T, K extends keyof T> = { [P in K]?: T[P] };

/** `sub` is a kind (`kitchen/island`) or, for floors, ceilings and walls, a room (`in:kitchen`). */
export function Wall({ room, sub, setSub, filter, setFilter, days, acts, between, endless }: { room?: RoomInfo; sub?: string | null; setSub?: (v: string | null) => void; filter: Filter; setFilter: (f: Filter) => void; days: number; acts: LookActs; between?: React.ReactNode; endless?: boolean }) {
  const [place, kind] = [sub?.startsWith("in:") ? sub.slice(3) : undefined, sub?.includes("/") ? sub : undefined];
  const ask: LookAsk = { room: room?.id, also: place, kind, days, ...filter };
  const q = useLooks(ask);
  const all = React.useMemo(() => {
    const once = new Set<string>();
    return (q.data?.pages ?? []).flatMap((p) => p.looks).filter((l) => !once.has(l.id) && once.add(l.id));
  }, [q.data]);
  const list = useThere(all);
  const first = q.data?.pages[0];
  // the choices of the section stay put while one of them is on
  const whole = useLooks({ room: room?.id, days }, !!room);
  const base: LookPage | undefined = room ? whole.data?.pages[0] : first;
  const [words, setWords] = React.useState(filter.q ?? "");
  const latest = React.useRef({ filter, setFilter });
  React.useEffect(() => {
    latest.current = { filter, setFilter };
  });
  React.useEffect(() => {
    const t = setTimeout(() => {
      const now = latest.current;
      if ((now.filter.q ?? "") !== words.trim()) now.setFilter({ ...now.filter, q: words.trim() || undefined });
    }, 350);
    return () => clearTimeout(t);
  }, [words]);
  const [had, setHad] = React.useState(filter.q);
  if (had !== filter.q) {
    setHad(filter.q);
    if ((filter.q ?? "") !== words.trim()) setWords(filter.q ?? "");
  }

  const end = React.useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = q;
  React.useEffect(() => {
    const el = end.current;
    if (!endless || !el || !hasNextPage || isFetchingNextPage) return;
    const o = new IntersectionObserver((e) => e[0].isIntersecting && void fetchNextPage(), { rootMargin: "1400px" });
    o.observe(el);
    return () => o.disconnect();
  }, [endless, hasNextPage, isFetchingNextPage, fetchNextPage]);

  const active = Object.values(filter).some(Boolean) || !!sub;
  const clear = () => (setFilter({}), setSub?.(null), setWords(""));
  const custom = !!filter.colour && !SWATCHES.some(([, c]) => c === filter.colour);
  const cut = between ? 30 : list.length;
  return (
    <div className="space-y-5">
      <div className="space-y-3">
        {!!base?.places.length && setSub && (
          <div role="radiogroup" aria-label="Room" className="flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] sm:flex-wrap">
            {[{ id: "", count: base.total }, ...base.places].map((p) => {
              const on = (place ?? "") === p.id;
              return <button key={p.id} type="button" role="radio" aria-checked={on} onClick={() => setSub(p.id ? `in:${p.id}` : null)} className={cn(chip, on ? "border-foreground bg-foreground text-background" : "bg-card hover:bg-accent")}>{p.id ? placeName(p.id) : "Every room"}</button>;
            })}
          </div>
        )}
        {!!base?.kinds.length && setSub && (
          <div role="group" aria-label="Kind" className="flex gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] sm:flex-wrap">
            {base.kinds.map((k) => {
              const on = kind === k.id;
              return <button key={k.id} type="button" aria-pressed={on} onClick={() => setSub(on ? null : k.id)} className={cn(chip, on ? "border-brand bg-brand text-brand-foreground" : "bg-card hover:bg-accent")}>{kindName(k.id)} <span className={cn("tabular-nums", on ? "opacity-70" : "text-muted-foreground")}>{k.count}</span></button>;
            })}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-52 flex-1 sm:max-w-72">
            <span className="sr-only">Search photos</span>
            <Search aria-hidden className="pointer-events-none absolute left-3.5 top-3 size-4 text-muted-foreground" />
            <input value={words} onChange={(e) => setWords(e.target.value)} placeholder={room ? `Search ${room.name.toLowerCase()}` : "Search: walnut bedroom, green kitchen"} className="h-10 w-full rounded-full border bg-card pl-10 pr-4 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </label>
          <div role="group" aria-label="Colour" className="flex h-10 items-center gap-1 rounded-full border bg-card px-2 max-sm:w-full max-sm:justify-between">
            {SWATCHES.map(([name, c]) => {
              const on = filter.colour === c;
              return <button key={c} type="button" aria-pressed={on} aria-label={name} title={name} onClick={() => setFilter({ ...filter, colour: on ? undefined : c })} className={cn("size-6 rounded-full ring-1 ring-black/15 transition hover:scale-115 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring dark:ring-white/25", on && "scale-110 ring-2 ring-foreground ring-offset-2 ring-offset-card dark:ring-foreground")} style={{ background: c }} />;
            })}
            <label title="Any colour" className={cn("relative ml-0.5 flex size-6 cursor-pointer items-center justify-center rounded-full ring-1 ring-black/15 focus-within:outline-2 focus-within:outline-ring dark:ring-white/25", custom && "ring-2 ring-foreground ring-offset-2 ring-offset-card")} style={custom ? { background: filter.colour!.split(",")[0] } : undefined}>
              <Pipette className={cn("size-3.5", custom && "mix-blend-difference text-white")} />
              <input type="color" aria-label="Any colour" value={custom ? filter.colour!.split(",")[0] : "#b4623f"} onChange={(e) => setFilter({ ...filter, colour: e.target.value })} className="absolute inset-0 cursor-pointer opacity-0" />
            </label>
          </div>
          <Pick label="Material or style" value={filter.topic} set={(topic) => setFilter({ ...filter, topic })} list={(first?.topics ?? []).filter((t) => !["sage", "olive", "emerald", "aqua", "blue", "burgundy", "terracotta", "chocolate", "butter", "blush", "cream", "black"].includes(t.id) || t.id === filter.topic)} />
          <Pick label="Country" value={filter.country} set={(country) => setFilter({ ...filter, country })} list={(first?.countries ?? []).map((c) => ({ ...c, name: COUNTRIES.find((x) => x.code === c.id)?.name ?? c.name }))} />
          {active && <button type="button" onClick={clear} className="flex h-10 items-center gap-1.5 px-2 text-sm font-medium underline-offset-4 hover:underline"><X className="size-4" /> Clear</button>}
          {first && <p aria-live="polite" className="ml-auto text-sm tabular-nums text-muted-foreground">{first.total.toLocaleString("en-IN")} {first.total === 1 ? "photo" : "photos"}</p>}
        </div>
      </div>
      {q.isPending ? (
        <Waiting />
      ) : q.isError && !list.length ? (
        <p role="alert" className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">The photos can&apos;t be reached right now. <button type="button" onClick={() => void q.refetch()} className="text-foreground underline underline-offset-2">Try again</button></p>
      ) : !list.length ? (
        <div className="rounded-2xl border border-dashed p-10 text-center text-sm text-muted-foreground">{active ? <>No photo has all of that. <button type="button" onClick={clear} className="text-foreground underline underline-offset-2">Clear the filters</button></> : "The first photos are being collected. They appear here in a few minutes."}</div>
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={JSON.stringify(ask)} initial={{ opacity: 0, y: 14 }} animate={{ opacity: q.isPlaceholderData ? 0.5 : 1, y: 0 }} transition={{ duration: 0.3 }} className="space-y-10">
            <Masonry list={list.slice(0, cut)} acts={acts} even={!endless && hasNextPage} />
            {between}
            {list.length > cut && <Masonry list={list.slice(cut)} acts={acts} />}
          </motion.div>
        </AnimatePresence>
      )}
      <div ref={end} className="flex min-h-12 items-center justify-center">
        {isFetchingNextPage ? <Loader2 aria-label="Loading more" className="size-5 animate-spin text-muted-foreground" /> : hasNextPage && !endless ? <button type="button" onClick={() => void fetchNextPage()} className="h-11 rounded-full border border-input bg-card px-6 text-sm font-medium transition hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring">Show more photos</button> : null}
      </div>
    </div>
  );
}
