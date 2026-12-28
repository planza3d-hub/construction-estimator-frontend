"use client";
// What slides in beside the home: about it, questions, and a wish to come.
import * as React from "react";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2, Eye, Heart, Mail, MapPin, MessageCircle, Phone, X } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { tour } from "@/lib/visits/api";
import { waNumber } from "@/lib/visits/look";
import type { OpenHome, Room, Spot } from "@/lib/visits/types";

const INPUT = "w-full rounded-lg border border-white/20 bg-white/8 px-3 text-[15px] text-white placeholder:text-white/45 focus:border-white/60 focus:outline-none";
const SEND = "h-12 w-full rounded-xl bg-[var(--accent-c)] text-[15px] font-semibold text-[var(--on-accent)] transition hover:brightness-110 disabled:opacity-50";

function Side({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  React.useEffect(() => { const f = (e: KeyboardEvent) => e.key === "Escape" && onClose(); addEventListener("keydown", f); return () => removeEventListener("keydown", f); }, [onClose]);
  return (
    <aside role="dialog" aria-label={title} className="visit-side absolute inset-y-0 right-0 z-30 flex w-[25rem] max-w-full select-text flex-col border-l border-white/15 bg-[#15181b]/95 shadow-2xl backdrop-blur-xl max-sm:inset-x-0 max-sm:top-auto max-sm:max-h-[82dvh] max-sm:w-auto max-sm:rounded-t-3xl max-sm:border-l-0 max-sm:border-t">
      <header className="flex items-center px-5 pb-3 pt-5"><h2 className="flex-1 text-xl font-semibold tracking-tight">{title}</h2><button type="button" aria-label="Close" onClick={onClose} className="grid size-9 place-items-center rounded-full bg-white/10 hover:bg-white/25"><X className="size-4.5" /></button></header>
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 pb-6">{children}</div>
    </aside>
  );
}

export function InfoPanel({ h, rooms, liked, picture, onRoom, onClose }: { h: OpenHome; rooms: Room[]; liked: Set<string>; picture: (r: Room) => string | null; onRoom: (id: string) => void; onClose: () => void }) {
  const d = h.data, c = d.contact ?? {}, wa = c.whatsapp || c.phone;
  return (
    <Side title={h.title} onClose={onClose}>
      {(d.place || d.price) && <div className="space-y-1">{d.price && <p className="text-2xl font-semibold text-[var(--accent-c)]">{d.price}</p>}{d.place && <p className="flex items-center gap-1.5 text-sm text-white/80"><MapPin className="size-4" /> {d.place}</p>}</div>}
      {!!d.facts?.length && <dl className="grid grid-cols-2 gap-2">{d.facts.map((f, i) => <div key={i} className="rounded-xl bg-white/8 px-3 py-2.5"><dt className="text-xs text-white/65">{f.label}</dt><dd className="text-[15px] font-semibold">{f.value}</dd></div>)}</dl>}
      {d.about && <p className="whitespace-pre-line text-[15px] leading-relaxed text-white/90">{d.about}</p>}
      {rooms.length > 0 && <div><h3 className="mb-2 text-sm font-semibold">Rooms</h3><ul className="grid grid-cols-2 gap-2">{rooms.map((r) => { const src = picture(r); return <li key={r.id}><button type="button" onClick={() => onRoom(r.id)} className="group relative block aspect-[4/3] w-full overflow-hidden rounded-xl text-left">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src && <img src={src} alt="" loading="lazy" className="size-full object-cover transition duration-500 group-hover:scale-105" />}<span className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-gradient-to-t from-black/85 to-transparent px-2.5 pb-2 pt-6 text-sm font-semibold">{r.name}{liked.has(r.id) && <Heart className="size-3.5 fill-[#ff5b6e] text-[#ff5b6e]" />}</span></button></li>; })}</ul></div>}
      {(c.name || c.phone || c.email || d.company) && <div className="rounded-2xl bg-white/8 p-4"><p className="font-semibold">{c.name || d.company}</p>{c.name && d.company && <p className="text-sm text-white/70">{d.company}</p>}
        <div className="mt-3 flex flex-wrap gap-2 [&_a]:flex [&_a]:h-10 [&_a]:items-center [&_a]:gap-2 [&_a]:rounded-lg [&_a]:bg-white/12 [&_a]:px-3.5 [&_a]:text-sm [&_a]:font-medium hover:[&_a]:bg-white/25 [&_svg]:size-4">
          {c.phone && <a href={`tel:${c.phone}`}><Phone /> Call</a>}
          {wa && <a href={`https://wa.me/${waNumber(wa)}?text=${encodeURIComponent(`I have a question about ${h.title}.`)}`} target="_blank" rel="noreferrer"><MessageCircle /> WhatsApp</a>}
          {c.email && <a href={`mailto:${c.email}?subject=${encodeURIComponent(h.title)}`}><Mail /> Email</a>}
        </div></div>}
      <p className="text-xs leading-relaxed text-white/55">This view was made from a video of the real home. Small things can look soft, and lengths are approximate. The signed papers count.</p>
    </Side>
  );
}

export function AskPanel({ k, h, room, here, onSpot, onSent, onClose }: { k: string; h: OpenHome; room: Room | null; here: () => Spot | null; onSpot: (s: Spot) => void; onSent: () => void; onClose: () => void }) {
  const [text, setText] = React.useState("");
  const send = useMutation({ mutationFn: () => tour.note(k, { kind: "question", text: text.trim(), room: room?.id ?? "", place: here() }), onSuccess: () => { setText(""); toast.success("Your question is on its way. The answer will be here."); onSent(); }, onError: (e) => toast.error(errorMessage(e)) });
  const old = h.notes.filter((n) => n.kind === "question").reverse(), name = (id: string) => h.data.rooms?.find((r) => r.id === id)?.name;
  return (
    <Side title="Ask about this home" onClose={onClose}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (text.trim()) send.mutate(); }}>
        <textarea aria-label="Your question" autoFocus maxLength={1000} rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="Is this cupboard included? Can the wall be another colour?" className={cn(INPUT, "py-2.5")} />
        <p className="flex items-center gap-1.5 text-xs text-white/70"><Eye className="size-3.5" /> We see where you stand{room ? `: ${room.name}` : ""}, so you can simply say &quot;this&quot;.</p>
        <button type="submit" disabled={!text.trim() || send.isPending || h.own} className={SEND}>{h.own ? "Customers can ask here" : send.isPending ? "Sending" : "Send the question"}</button>
      </form>
      {old.length > 0 && <ul className="space-y-3 border-t border-white/12 pt-5">{old.map((n) => <li key={n.id} className="space-y-2 rounded-2xl bg-white/8 p-3.5"><p className="text-[15px]">{n.text}</p><p className="flex flex-wrap items-center gap-x-3 text-xs text-white/60">{formatDateTime(n.at)}{n.place && <button type="button" onClick={() => onSpot(n.place!)} className="font-semibold text-[var(--accent-c)] hover:underline">{name(n.room) ?? "Show the place"}</button>}</p>{n.answer ? <p className="rounded-xl bg-white/10 p-3 text-sm"><span className="mb-0.5 block text-xs font-semibold text-[var(--accent-c)]">{n.answered_by}</span>{n.answer}</p> : <p className="text-xs text-white/60">Waiting for an answer</p>}</li>)}</ul>}
    </Side>
  );
}

export function VisitPanel({ k, h, onClose }: { k: string; h: OpenHome; onClose: () => void }) {
  const [name, setName] = React.useState(h.for_name);
  const [phone, setPhone] = React.useState("");
  const [day, setDay] = React.useState("");
  const [text, setText] = React.useState("");
  const [today] = React.useState(() => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10));
  const send = useMutation({ mutationFn: () => tour.note(k, { kind: "visit", name: name.trim(), phone: phone.trim(), on_day: day || null, text: text.trim() }), onError: (e) => toast.error(errorMessage(e)) });
  return (
    <Side title={h.purpose === "sale" ? "Visit in person" : "Meet us there"} onClose={onClose}>
      {send.isSuccess ? <div className="space-y-3 py-8 text-center"><CheckCircle2 className="mx-auto size-12 text-[#4ade80]" /><p className="text-lg font-semibold">Thank you, {name.trim().split(" ")[0]}</p><p className="text-sm text-white/80">We will call you to confirm the day and time.</p><button type="button" onClick={onClose} className={SEND}>Back to the home</button></div> : (
        <form className="space-y-4 [&_label]:block [&_label]:space-y-1.5 [&_label]:text-sm [&_label]:font-medium" onSubmit={(e) => { e.preventDefault(); send.mutate(); }}>
          <p className="text-sm text-white/80">Choose a day that suits you. We call to confirm it.</p>
          <label>Your name<input required maxLength={120} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} className={cn(INPUT, "h-11")} /></label>
          <label>Phone number<input required type="tel" autoComplete="tel" maxLength={30} value={phone} onChange={(e) => setPhone(e.target.value)} className={cn(INPUT, "h-11")} /></label>
          <label>Day<input type="date" min={today} value={day} onChange={(e) => setDay(e.target.value)} className={cn(INPUT, "h-11 [color-scheme:dark]")} /></label>
          <label>Anything we should know?<textarea rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} className={cn(INPUT, "py-2.5")} /></label>
          <button type="submit" disabled={send.isPending || h.own || !name.trim() || !phone.trim()} className={SEND}>{h.own ? "Customers can book here" : send.isPending ? "Sending" : "Ask for this visit"}</button>
        </form>)}
    </Side>
  );
}
