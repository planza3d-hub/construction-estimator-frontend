"use client";
import * as React from "react";
import { CalendarHeart, Check, Copy, Eye, Flag, Heart, MapPin, MapPinPlus, MessageCircle, Phone, Plus, Ruler, Share2, Sparkles, Trash2, Users, X } from "lucide-react";
import { toast } from "sonner";
import { formatDateTime, formatDate, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Input, InputWithUnit, Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Pick } from "@/components/documents/pick";
import { visits } from "@/lib/visits/api";
import { fromLetterhead, useBuilder, useVisitsDo } from "@/lib/visits/hooks";
import { clock, goodColour, howLong, waNumber } from "@/lib/visits/look";
import type { Home, HomeData, Link, OfficeNote, P3, Purpose, Room, ScanResult, Spot, Tag } from "@/lib/visits/types";
import { dist } from "@/lib/visits/way";
import type { Engine, Now } from "./engine";

export type Save = (n: Partial<HomeData>) => void;
type Picking = { words: string; got: (p: P3) => void } | null;
const newId = () => Math.random().toString(36).slice(2, 12);

const NAMES = ["Entrance", "Living room", "Dining", "Kitchen", "Utility", "Balcony", "Pooja room", "Master bedroom", "Bedroom 2", "Bedroom 3", "Bathroom", "Attached bathroom", "Passage", "Staircase", "Terrace", "Parking", "Garden", "Outside"];

export function RoomsTab({ home, scans, data, rooms, engine, now, save, picture, pick, setPick }: { home: Home; scans: { id: string; result: ScanResult }[]; data: HomeData; rooms: Room[]; engine: Engine | null; now: Now; save: Save; picture: (r: Room) => string | null; pick: Picking; setPick: (p: Picking) => void }) {
  const builder = useBuilder();
  const [open, setOpen] = React.useState<string | null>(null);
  const piece = engine?.pieces[now.piece], still = (scan: string, part: number, t: number) => scans.find((s) => s.id === scan)?.result.stills.filter((s) => s.part === part).sort((a, b) => Math.abs(a.at - t) - Math.abs(b.at - t))[0]?.file ?? "";
  // a room lasts until the next one begins
  const put = (list: Room[]) => {
    const sorted = [...list].sort((a, b) => (a.scan === b.scan ? a.part - b.part || a.from - b.from : 0));
    save({ rooms: sorted.map((r, i) => { const n = sorted[i + 1], s = scans.find((x) => x.id === r.scan), end = s?.result.parts[r.part]?.path.at(-1)?.t ?? r.to; const to = n && n.scan === r.scan && n.part === r.part ? Math.max(r.from, n.from - 0.1) : end; return { ...r, to, best: Math.min(Math.max(r.best, r.from), to) }; }) });
  };
  const change = (id: string, n: Partial<Room>) => put(rooms.map((r) => (r.id === id ? { ...r, ...n } : r)));
  const read = useVisitsDo(async () => {
    const all: Room[] = [];
    let about = "";
    for (const s of scans) {
      const r = await visits.readRooms(s.id), st = s.result.stills;
      about ||= r.about;
      all.push(...r.rooms.map((x) => ({ id: newId(), name: x.name, note: x.note, scan: s.id, part: st[x.from].part, from: st[x.from].at, to: st[x.to].at, best: st[x.best].at, still: st[x.best].file })));
    }
    put(all);
    if (!data.about && about) save({ about });
  }, { done: "Rooms named. Please check them." });
  const addHere = () => { if (!piece || !engine) return; const t = now.t, id = newId(); put([...rooms, { id, name: "New room", note: "", scan: piece.scan, part: piece.part, from: rooms.some((r) => r.scan === piece.scan && r.part === piece.part) ? t : (engine.ways[now.piece].from), to: t, best: t, still: still(piece.scan, piece.part, t) }]); setOpen(id); };
  const tags = data.tags ?? [];
  const addTag = () => setPick(pick ? null : { words: "Touch the thing you want to point out", got: (at) => { const from = engine!.here(); save({ tags: [...tags, { id: newId(), scan: from.scan, part: from.part, at, from, title: "", text: "" }] }); setPick(null); } });
  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2"><h3 className="flex-1 text-sm font-semibold">Rooms on the way</h3>
          {builder?.names_rooms && <Button type="button" size="xs" variant="soft" loading={read.isPending} onClick={() => read.mutate(undefined)}><Sparkles /> {rooms.length ? "Name them again" : "Name them for me"}</Button>}
          <Button type="button" size="xs" variant="outline" disabled={!now.ready || now.mode === "above"} onClick={addHere}><Plus /> Begins here</Button></div>
        {!rooms.length && <p className="rounded-xl bg-muted p-3.5 text-[13px] leading-relaxed text-muted-foreground">Start the guided tour, stop where a room begins and press “Begins here”. Your customer can then jump to every room.</p>}
        <ul className="space-y-2">{rooms.map((r) => {
          const src = picture(r), on = open === r.id;
          return (
            <li key={r.id} className={cn("overflow-hidden rounded-xl border bg-card transition", now.room === r.id && "border-ring")}>
              <div className="flex items-center gap-3 p-2"><button type="button" onClick={() => engine?.room(r.id)} aria-label={`Go to ${r.name}`} className="h-12 w-16 shrink-0 overflow-hidden rounded-lg bg-muted">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {src && <img src={src} alt="" className="size-full object-cover" />}</button>
                <button type="button" aria-expanded={on} onClick={() => setOpen(on ? null : r.id)} className="min-w-0 flex-1 text-left"><span className="block truncate text-sm font-semibold">{r.name}</span><span className="tabular block truncate text-xs text-muted-foreground">{r.note || `From ${clock(r.from)}`}</span></button></div>
              {on && <div className="space-y-3 border-t p-3">
                <Field label="Name" htmlFor={`r${r.id}`}><Input id={`r${r.id}`} list="room-names" maxLength={40} value={r.name} onChange={(e) => change(r.id, { name: e.target.value })} /></Field>
                <Field label="What is special here" htmlFor={`n${r.id}`}><Textarea id={`n${r.id}`} maxLength={240} className="min-h-16" value={r.note} onChange={(e) => change(r.id, { note: e.target.value })} /></Field>
                <div className="flex flex-wrap gap-2"><Button type="button" size="xs" variant="outline" disabled={piece?.scan !== r.scan || piece?.part !== r.part || now.mode === "above"} onClick={() => { change(r.id, { best: now.t, from: Math.min(r.from, now.t), still: still(r.scan, r.part, now.t) }); toast.success("This is now the first view of the room"); }}><Eye /> Best view is here</Button>
                  <Button type="button" size="xs" variant="outline" disabled={piece?.scan !== r.scan || piece?.part !== r.part || now.mode === "above"} onClick={() => change(r.id, { from: now.t })}><Flag /> It begins here</Button>
                  <Button type="button" size="xs" variant="ghost" onClick={() => put(rooms.filter((x) => x.id !== r.id))}><Trash2 /> Remove</Button></div></div>}
            </li>);
        })}</ul>
        <datalist id="room-names">{NAMES.map((n) => <option key={n} value={n} />)}</datalist>
      </section>
      <section className="space-y-3 border-t pt-6">
        <div className="flex items-center gap-2"><h3 className="flex-1 text-sm font-semibold">Things to point out</h3><Button type="button" size="xs" variant="outline" disabled={!now.ready || now.mode === "above"} onClick={addTag}><MapPinPlus /> Add a point</Button></div>
        {!tags.length && <p className="text-[13px] text-muted-foreground">Italian marble, soft-close drawers, a brand: a dot in the home that opens your words.</p>}
        <ul className="space-y-2">{tags.map((t) => <TagRow key={t.id} t={t} onGo={() => engine?.spot(t.from)} onChange={(n) => save({ tags: tags.map((x) => (x.id === t.id ? { ...x, ...n } : x)) })} onRemove={() => save({ tags: tags.filter((x) => x.id !== t.id) })} />)}</ul>
      </section>
      <section className="space-y-3 border-t pt-6"><h3 className="text-sm font-semibold">Where the visit starts</h3>
        <div className="flex flex-wrap gap-2"><Button type="button" size="xs" variant="outline" disabled={!now.ready || now.mode === "above"} onClick={() => { save({ start: engine!.here() }); toast.success("Visits by foot start here"); }}><MapPin /> Start here</Button>{data.start && <><Button type="button" size="xs" variant="ghost" onClick={() => engine?.spot(data.start!)}>Show</Button><Button type="button" size="xs" variant="ghost" onClick={() => save({ start: undefined })}>Back to the beginning of the video</Button></>}</div></section>
      <p className="sr-only">{home.title}</p>
    </div>
  );
}

const TagRow = ({ t, onGo, onChange, onRemove }: { t: Tag; onGo: () => void; onChange: (n: Partial<Tag>) => void; onRemove: () => void }) => (
  <li className="space-y-2 rounded-xl border bg-card p-3">
    <div className="flex gap-2"><Input aria-label="Name of this point" autoFocus={!t.title} placeholder="Name, for example Quartz counter" maxLength={60} value={t.title} onChange={(e) => onChange({ title: e.target.value })} /><Button type="button" size="icon" variant="ghost" aria-label="Show it" onClick={onGo}><Eye /></Button><Button type="button" size="icon" variant="ghost" aria-label="Remove this point" onClick={onRemove}><Trash2 /></Button></div>
    <Textarea aria-label="Words for this point" placeholder="What should they know?" className="min-h-14" maxLength={600} value={t.text} onChange={(e) => onChange({ text: e.target.value })} />
  </li>
);

const FACTS = ["Size", "Bedrooms", "Bathrooms", "Floor", "Facing", "Parking", "RERA number", "Ready to move in"];
type Draft = { d: { title: string; purpose: Purpose; project_id: string | null; data: HomeData }; change: (f: (o: Draft["d"]) => Draft["d"]) => void; data: Save };

export function DetailsTab({ draft, engine, pick, setPick }: { draft: Draft; engine: Engine | null; pick: Picking; setPick: (p: Picking) => void }) {
  const { d, change, data: save } = draft, x = d.data, facts = x.facts ?? [], c = x.contact ?? {}, hide = x.hide ?? {};
  const [found, setFound] = React.useState<number | null>(null);
  const [real, setReal] = React.useState("");
  const measure = () => {
    if (pick) return setPick(null);
    setFound(null);
    setPick({ words: "Touch one end of something you know the size of", got: (a) => setPick({ words: "Now touch the other end", got: (b) => { setFound(dist(a, b)); setPick(null); } }) });
  };
  const head = useVisitsDo(fromLetterhead, { then: (h) => { if (!h.company) return void toast("Add your letterhead under Documents first."); save({ company: h.company, logo: h.logo, accent: h.accent ?? x.accent, contact: { ...h.contact, ...Object.fromEntries(Object.entries(c).filter(([, v]) => v)) } }); toast.success("Taken from your letterhead"); } });
  const fact = (i: number, n: Partial<{ label: string; value: string }>) => save({ facts: facts.map((f, k) => (k === i ? { ...f, ...n } : f)) });
  return (
    <div className="space-y-5">
      <Field label="Name of the property" htmlFor="d-t"><Input id="d-t" maxLength={120} value={d.title} onChange={(e) => change((o) => ({ ...o, title: e.target.value }))} /></Field>
      <Field label="What is it for?"><Segmented aria-label="What is it for?" value={d.purpose} onChange={(v) => change((o) => ({ ...o, purpose: v }))} options={[{ value: "sale", label: "To sell it" }, { value: "client", label: "To show the owner" }]} className="w-fit" /></Field>
      <div className="grid grid-cols-2 gap-3"><Field label="Place" htmlFor="d-p"><Input id="d-p" maxLength={120} placeholder="Whitefield, Bengaluru" value={x.place ?? ""} onChange={(e) => save({ place: e.target.value })} /></Field>
        <Field label="Price" htmlFor="d-c" optional><Input id="d-c" maxLength={60} placeholder="₹ 1.25 crore" value={x.price ?? ""} onChange={(e) => save({ price: e.target.value })} /></Field></div>
      <Field label="About the home" htmlFor="d-a"><Textarea id="d-a" maxLength={3000} className="min-h-28" value={x.about ?? ""} onChange={(e) => save({ about: e.target.value })} /></Field>
      <div className="space-y-2"><p className="text-[13px] font-medium">Facts</p>
        {facts.map((f, i) => <div key={i} className="flex gap-2"><Input aria-label="Fact" maxLength={40} list="facts" value={f.label} onChange={(e) => fact(i, { label: e.target.value })} /><Input aria-label="Value" maxLength={80} value={f.value} onChange={(e) => fact(i, { value: e.target.value })} /><Button type="button" size="icon" variant="ghost" aria-label={`Remove ${f.label}`} onClick={() => save({ facts: facts.filter((_, k) => k !== i) })}><X /></Button></div>)}
        <datalist id="facts">{FACTS.map((f) => <option key={f} value={f} />)}</datalist>
        <div className="flex flex-wrap gap-1.5">{FACTS.filter((f) => !facts.some((y) => y.label === f)).slice(0, 5).map((f) => <button key={f} type="button" onClick={() => save({ facts: [...facts, { label: f, value: "" }] })} className="rounded-full border px-2.5 py-1 text-xs font-medium transition hover:border-foreground/50">+ {f}</button>)}</div></div>

      <section className="space-y-3 border-t pt-5"><div className="flex items-center"><h3 className="flex-1 text-sm font-semibold">Your company on the page</h3><Button type="button" size="xs" variant="outline" loading={head.isPending} onClick={() => head.mutate(undefined)}>Take from the letterhead</Button></div>
        <div className="flex items-center gap-3">{x.logo && <span className="relative rounded-lg border bg-white p-1.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={x.logo} alt="Your logo" className="h-9 max-w-24 object-contain" /><button type="button" aria-label="Remove the logo" onClick={() => save({ logo: undefined })} className="absolute -right-2 -top-2 rounded-full border bg-card p-0.5"><X className="size-3" /></button></span>}
          <Input aria-label="Company" placeholder="Company" maxLength={120} value={x.company ?? ""} onChange={(e) => save({ company: e.target.value })} />
          <input type="color" aria-label="Colour of the buttons" title="Colour of the buttons" value={goodColour(x.accent)} onChange={(e) => save({ accent: e.target.value })} className="h-9 w-11 shrink-0 cursor-pointer rounded-lg border bg-card p-1" /></div>
        <div className="grid grid-cols-2 gap-3">{([["name", "Contact person", "name"], ["phone", "Phone", "tel"], ["whatsapp", "WhatsApp", "tel"], ["email", "Email", "email"]] as const).map(([k, l, t]) => <Field key={k} label={l} htmlFor={`c-${k}`}><Input id={`c-${k}`} type={t === "name" ? "text" : t} maxLength={120} value={c[k] ?? ""} onChange={(e) => save({ contact: { ...c, [k]: e.target.value } })} /></Field>)}</div></section>

      <section className="space-y-3 border-t pt-5"><h3 className="text-sm font-semibold">What customers can use</h3>
        {([["film", "The original video"], ["measure", "Measuring"], ["ask", "Questions and visit requests"]] as const).map(([k, l]) => <label key={k} className="flex items-center justify-between text-sm">{l}<Switch checked={!hide[k]} onCheckedChange={(v) => save({ hide: { ...hide, [k]: !v } })} aria-label={l} /></label>)}</section>

      <section className="space-y-3 border-t pt-5"><h3 className="flex items-center gap-2 text-sm font-semibold"><Ruler className="size-4" /> Right lengths</h3>
        <p className="text-[13px] leading-relaxed text-muted-foreground">Lengths are estimated from how high a phone is usually held. Measure one thing you know, such as a door of 2.10 m, and all lengths become right.</p>
        {found === null ? <Button type="button" size="sm" variant="outline" disabled={!engine} onClick={measure}>{pick ? "Cancel" : "Measure something I know"}</Button> : <form className="flex items-end gap-2" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); const v = Number(real); if (v > 0.1 && v < 50 && found > 0.05) { save({ scale: Math.round((v / found) * 1000) / 1000 }); setFound(null); setReal(""); toast.success("Lengths are right now"); } }}><Field label={`Shown as ${(found * (x.scale ?? 1)).toFixed(2)} m. True length`} htmlFor="d-l"><InputWithUnit id="d-l" autoFocus inputMode="decimal" unit="m" value={real} onChange={(e) => setReal(e.target.value.replace(",", "."))} /></Field><Button type="submit">Set</Button><Button type="button" variant="ghost" onClick={() => setFound(null)}>Cancel</Button></form>}
        {x.scale && x.scale !== 1 && <p className="text-xs text-muted-foreground">Corrected by {Math.round((x.scale - 1) * 100)}%. <button type="button" className="font-semibold underline" onClick={() => save({ scale: undefined })}>Take back</button></p>}</section>
    </div>
  );
}

const DAYS = [["7", "7 days"], ["30", "30 days"], ["90", "3 months"], ["", "No end"]] as const;
export function LinksTab({ home, links, rooms, host, onHost }: { home: Home; links?: Link[]; rooms: Room[]; host: Link | null; onHost: (l: Link | null) => void }) {
  const [name, setName] = React.useState(""), [phone, setPhone] = React.useState(""), [days, setDays] = React.useState("30");
  const [drop, setDrop] = React.useState<Link | null>(null);
  const add = useVisitsDo(() => visits.addLink(home.id, { for_name: name.trim(), for_phone: phone.trim(), is_on: true, ends_at: days ? new Date(Date.now() + Number(days) * 864e5).toISOString() : null }), { done: "The link is ready", then: () => { setName(""); setPhone(""); } });
  const change = useVisitsDo((l: Link) => visits.changeLink(l.id, l));
  const del = useVisitsDo(visits.removeLink, { done: "Link deleted", then: () => setDrop(null) });
  const url = (l: Link) => `${location.origin}/visit/${l.key}`, here = typeof location !== "undefined" && /^(localhost|127\.)/.test(location.hostname);
  const words = (l: Link) => `Hello ${l.for_name}, please walk through ${home.title} from where you are:\n${url(l)}`;
  const [now] = React.useState(() => Date.now());
  return (
    <div className="space-y-6">
      <form className="space-y-3 rounded-2xl bg-muted p-4" onSubmit={(e) => { e.preventDefault(); if (name.trim()) add.mutate(undefined); }}>
        <h3 className="text-sm font-semibold">A link for one customer</h3>
        <Field label="Name" htmlFor="l-n"><Input id="l-n" maxLength={120} placeholder="Priya Sharma" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-3"><Field label="Phone" htmlFor="l-p" optional><Input id="l-p" type="tel" maxLength={30} value={phone} onChange={(e) => setPhone(e.target.value)} /></Field><Field label="Open for" htmlFor="l-d"><Pick id="l-d" value={days} onChange={(e) => setDays(e.target.value)}>{DAYS.map(([v, l]) => <option key={l} value={v}>{l}</option>)}</Pick></Field></div>
        <Button type="submit" className="w-full" disabled={!name.trim()} loading={add.isPending}><Share2 /> Make the link</Button>
        {here && <p className="text-xs leading-relaxed text-muted-foreground">The software runs on this computer only, so links open on this computer only. Once it is online, they open everywhere.</p>}
      </form>
      {!links ? <Skeleton className="h-28 rounded-xl" /> : (
        <ul className="space-y-3">{links.map((l) => {
          const over = !!l.ends_at && new Date(l.ends_at).getTime() < now, off = !l.is_on || over, top = Object.entries(l.rooms).map(([id, s]) => ({ r: rooms.find((x) => x.id === id), s: Number(s) })).filter((x) => x.r && x.s > 0).sort((a, b) => b.s - a.s).slice(0, 3), most = top[0]?.s ?? 1;
          return (
            <li key={l.id} className={cn("space-y-3 rounded-2xl border bg-card p-4", l.now && "border-[#1f8a55]")}>
              <div className="flex items-start gap-2"><div className="min-w-0 flex-1"><p className="truncate font-semibold">{l.for_name}</p><p className="text-xs text-muted-foreground">{l.visits ? `${l.visits === 1 ? "1 visit" : `${l.visits} visits`}, ${howLong(l.seconds)} inside, last ${formatRelative(l.last_at)}${l.device ? `, ${l.device.toLowerCase()}` : ""}` : "Not opened yet"}</p></div>
                {l.now ? <Badge variant="success" dot>Inside now</Badge> : off ? <Badge variant="neutral">{over ? "Ended" : "Off"}</Badge> : l.ends_at && <Badge variant="neutral">Until {formatDate(l.ends_at)}</Badge>}</div>
              {top.length > 0 && <ul className="space-y-1.5" aria-label="Where they looked longest">{top.map(({ r, s }) => <li key={r!.id} className="grid grid-cols-[6.5rem_1fr_3rem] items-center gap-2 text-xs"><span className="truncate">{r!.name}</span><span className="h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-[var(--series-1)]" style={{ width: `${(s / most) * 100}%` }} /></span><span className="tabular text-right text-muted-foreground">{howLong(s)}</span></li>)}</ul>}
              <div className="flex flex-wrap gap-1.5">
                {!off && <><Button size="xs" asChild><a href={`https://wa.me/${l.for_phone ? waNumber(l.for_phone) : ""}?text=${encodeURIComponent(words(l))}`} target="_blank" rel="noreferrer"><MessageCircle /> WhatsApp</a></Button>
                  <Button size="xs" variant="outline" onClick={() => void navigator.clipboard.writeText(url(l)).then(() => toast.success("Link copied"), () => toast.error("Copying was not allowed. Open the link and copy its address."))}><Copy /> Copy</Button>
                  <Button size="xs" variant={host?.id === l.id ? "secondary" : l.now ? "soft" : "outline"} onClick={() => onHost(host?.id === l.id ? null : l)}><Users /> {host?.id === l.id ? "End the walk" : "Walk together"}</Button></>}
                {over ? <Button size="xs" variant="outline" onClick={() => change.mutate({ ...l, is_on: true, ends_at: new Date(Date.now() + 30 * 864e5).toISOString() })}>Open for 30 more days</Button> : <Button size="xs" variant="ghost" onClick={() => change.mutate({ ...l, is_on: !l.is_on })}>{l.is_on ? "Turn off" : "Turn on"}</Button>}
                <Button size="icon-xs" variant="ghost" aria-label={`Delete the link for ${l.for_name}`} className="ml-auto" onClick={() => setDrop(l)}><Trash2 /></Button>
              </div>
            </li>);
        })}</ul>)}
      <ConfirmDialog open={!!drop} onOpenChange={(o) => !o && setDrop(null)} title={`Delete the link for ${drop?.for_name}?`} description="It stops working, and their visits and questions are deleted. To only close it, turn it off." confirmLabel="Delete" destructive loading={del.isPending} onConfirm={() => del.mutate(drop!.id)} />
    </div>
  );
}

export function QuestionsTab({ notes, rooms, onSpot }: { notes?: OfficeNote[]; rooms: Room[]; onSpot: (s: Spot) => void }) {
  if (!notes) return <Skeleton className="h-28 rounded-xl" />;
  const likes = new Map<string, string[]>();
  for (const n of notes) if (n.kind === "like") likes.set(n.room, [...(likes.get(n.room) ?? []), n.for_name]);
  const list = notes.filter((n) => n.kind !== "like").sort((a, b) => Number(a.done) - Number(b.done));
  if (!notes.length) return <p className="rounded-xl bg-muted p-4 text-[13px] leading-relaxed text-muted-foreground">Questions, wishes for a visit and the rooms your customers like are shown here.</p>;
  return (
    <div className="space-y-6">
      {likes.size > 0 && <ul className="flex flex-wrap gap-2">{[...likes].sort((a, b) => b[1].length - a[1].length).map(([id, who]) => { const r = rooms.find((x) => x.id === id); return r && <li key={id} title={who.join(", ")} className="flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-medium"><Heart className="size-3.5 fill-[#e5484d] text-[#e5484d]" /> {r.name} {who.length > 1 ? who.length : who[0]}</li>; })}</ul>}
      <ul className="space-y-3">{list.map((n) => <Ask key={n.id} n={n} room={rooms.find((r) => r.id === n.room)?.name} onSpot={onSpot} />)}</ul>
    </div>
  );
}
function Ask({ n, room, onSpot }: { n: OfficeNote; room?: string; onSpot: (s: Spot) => void }) {
  const [text, setText] = React.useState(n.answer);
  const save = useVisitsDo((b: { answer: string; done: boolean }) => visits.answer(n.id, b));
  return (
    <li className={cn("space-y-2.5 rounded-2xl border bg-card p-4", n.done && "opacity-75")}>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">{n.kind === "visit" && <CalendarHeart className="size-4 text-foreground" />}<span className="font-semibold text-foreground">{n.name || n.for_name}</span> {formatDateTime(n.at)}</div>
      {n.kind === "visit" && <p className="text-[15px] font-semibold">Wants to come{n.on_day ? ` on ${formatDate(n.on_day)}` : ""}</p>}
      {n.text && <p className="text-sm">{n.text}</p>}
      <div className="flex flex-wrap gap-1.5">{n.place && <Button size="xs" variant="outline" onClick={() => onSpot(n.place!)}><Eye /> {room ? `Look: ${room}` : "Look where they stand"}</Button>}{n.phone && <Button size="xs" variant="outline" asChild><a href={`tel:${n.phone}`}><Phone /> {n.phone}</a></Button>}
        {n.kind === "visit" && <Button size="xs" variant={n.done ? "ghost" : "default"} loading={save.isPending} onClick={() => save.mutate({ answer: n.answer, done: !n.done })}><Check /> {n.done ? "Open again" : "Done"}</Button>}</div>
      {n.kind === "question" && <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) save.mutate({ answer: text.trim(), done: true }); }}><Textarea aria-label={`Answer to ${n.for_name}`} placeholder="Your answer. The customer sees it on the same page." className="min-h-16" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} /><Button type="submit" size="xs" disabled={!text.trim() || text.trim() === n.answer} loading={save.isPending}>{n.answer ? "Change the answer" : "Answer"}</Button></form>}
    </li>
  );
}
