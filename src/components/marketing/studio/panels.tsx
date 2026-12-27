"use client";
import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Film, Images, Mic, Plus, RefreshCw, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { useAct } from "@/lib/marketing/hooks";
import { sk, studio, useTargets } from "@/lib/studio/api";
import type { Assets } from "@/lib/studio/draw";
import { artShape } from "@/lib/studio/artist";
import { wordsOf } from "@/lib/studio/art";
import { freeOf, theme } from "@/lib/studio/draw";
import { type Brand, type Design, type Drawing, FORMATS, LOOKS, MUSIC, type Move, PLAIN, type Part, type Scene, type Style, TONES } from "@/lib/studio/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { ArrangePanel } from "./arrange";
import { NotConnected, PhotoDialog, Thumb } from "./photos";
import { Stage } from "./stage";

/** `merge`: changes with the same name in a row are one step for undo. */
export type SetDesign = (f: (d: Design) => Design, merge?: string) => void;
export interface PanelProps { d: Design; set: SetDesign; index: number; brand: Brand; assets: Assets }

export const setScene = (i: number, p: Partial<Scene>) => (d: Design): Design => ({ ...d, scenes: d.scenes.map((s, n) => (n === i ? { ...s, ...p } : s)) });

export function TextPanel({ d, set, index, onPlace }: PanelProps & { onPlace: () => void }) {
  const s = d.scenes[index], free = freeOf(d, s);
  const lost = free && (["kicker", "headline", "sub", "points", "big", "small", "button", "more"] as Part[]).some((p) => wordsOf(s, p, 0) && !free.some((l) => (l.type === "text" || l.type === "list") && l.part === p));
  const line = (k: "kicker" | "headline" | "sub" | "big" | "small" | "button", label: string, max: number, area = false) => {
    const p = { id: `tx-${k}`, value: s[k], maxLength: max, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(setScene(index, { [k]: e.target.value }), `${s.id}-${k}`) };
    return <Field label={label} htmlFor={p.id}>{area ? <Textarea {...p} className="min-h-14" /> : <Input {...p} />}</Field>;
  };
  const points = (l: string[], merge?: string) => set(setScene(index, { points: l }), merge);
  return (
    <div className="space-y-4">
      {s.meaning && <div className="rounded-xl bg-muted/60 p-3 text-[13px]"><p className="text-xs font-medium text-muted-foreground">In English</p><p className="mt-0.5">{s.meaning}</p></div>}
      {lost && <div className="flex items-center gap-3 rounded-xl bg-info-soft p-3 text-[13px] text-info-soft-foreground"><span className="flex-1">Some of these words are not in the picture yet.</span><Button type="button" size="xs" onClick={onPlace}>Put them in</Button></div>}
      {line("headline", "Headline", 120, true)}
      {line("sub", "Line below", 200, true)}
      {line("kicker", "Small line above", 60)}
      <Field label="Points">
        <div className="space-y-2">
          {s.points.map((p, i) => <div key={i} className="flex gap-1.5"><Input aria-label={`Point ${i + 1}`} value={p} maxLength={70} onChange={(e) => points(s.points.map((x, n) => (n === i ? e.target.value : x)), `${s.id}-p${i}`)} /><Button type="button" size="icon" variant="ghost" aria-label={`Remove point ${i + 1}`} onClick={() => points(s.points.filter((_, n) => n !== i))}><X /></Button></div>)}
          {s.points.length < 5 && <Button type="button" size="sm" variant="outline" onClick={() => points([...s.points, ""])}><Plus /> Add a point</Button>}
        </div>
      </Field>
      <div className="grid grid-cols-2 gap-3">{line("big", "Price or number", 24)}{line("small", "What it means", 48)}</div>
      {line("button", "Button", 48)}
      {!!s.more?.length && <Field label="More words">{s.more.map((p, i) => <Input key={i} aria-label={`More words ${i + 1}`} value={p} maxLength={90} className="mb-2" onChange={(e) => set(setScene(index, { more: s.more!.map((x, n) => (n === i ? e.target.value : x)) }), `${s.id}-m${i}`)} />)}</Field>}
      {d.kind === "video" && line2(s, index, set)}
    </div>
  );
}
const line2 = (s: Scene, index: number, set: SetDesign) => (
  <Field label="What the voice says" htmlFor="tx-voice" hint={`About ${Math.max(1, Math.round(s.voice.split(/\s+/).filter(Boolean).length / 2.2))} seconds`}><Textarea id="tx-voice" value={s.voice} maxLength={500} onChange={(e) => set(setScene(index, { voice: e.target.value }), `${s.id}-voice`)} className="min-h-16" /></Field>
);

export const setDrawing = (scene: number, i: number, p: Partial<Drawing>) => (d: Design): Design => setScene(scene, { drawings: d.scenes[scene].drawings?.map((o, n) => (n === i ? { ...o, ...p } : o)) })(d);

export interface Hand { chosen: number | null; onChoose: (i: number | null) => void; onAnew: () => void; onShape: (f: Design["format"]) => void }
export function LookPanel({ d, set, index, brand, assets, chosen, onChoose, onAnew, onShape }: PanelProps & Hand) {
  const free = !!freeOf(d, d.scenes[index]), any = artShape(d, d.format);
  const own = d.style ?? PLAIN, now = theme(d.tone, brand, own);
  const style = (p: Partial<Style>, merge?: string) => set((o) => ({ ...o, style: { ...(o.style ?? PLAIN), ...p } }), merge);
  const show = (k: keyof Design["show"], label: string, has: boolean) => (
    <label className="flex items-center justify-between gap-3 text-sm"><span>{label}{!has && <span className="text-muted-foreground"> (not filled in)</span>}</span><Switch checked={d.show[k]} disabled={!has || !!d.sender} onCheckedChange={(x) => set((o) => ({ ...o, show: { ...o.show, [k]: x } }))} /></label>
  );
  return (
    <div className="space-y-5">
      <Field label="Layout">
        {any ? (
          <button type="button" aria-pressed={!d.plain} onClick={() => d.plain && set((o) => ({ ...o, plain: false }))} className={cn("mb-2 flex w-full items-center gap-3 rounded-lg p-1.5 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", !d.plain ? "bg-primary-soft ring-2 ring-brand" : "hover:bg-accent")}>
            <span className="block w-12 shrink-0 overflow-hidden rounded"><Stage design={{ ...d, plain: false, format: any }} index={index} assets={assets} brand={brand} px={48} label="Made for you" /></span>
            <span className="text-[13px] font-medium">Made for you<span className="block text-xs font-normal text-muted-foreground">Designed freely for your wish</span></span>
          </button>
        ) : <Button type="button" size="sm" variant="soft" className="mb-3 w-full" onClick={onAnew}><Sparkles /> Design it freely for me</Button>}
        {any && <p className="mb-1 mt-3 text-xs text-muted-foreground">Or a ready-made layout</p>}
        <div className="grid grid-cols-4 gap-2">
          {LOOKS.map((l) => (
            <button key={l.value} type="button" aria-pressed={!free && d.look === l.value} onClick={() => set((o) => ({ ...o, look: l.value, plain: true }))} className={cn("rounded-lg p-1 text-center transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", !free && d.look === l.value ? "bg-primary-soft ring-2 ring-brand" : "hover:bg-accent")}>
              <span className="block overflow-hidden rounded"><Stage design={{ ...d, look: l.value, plain: true }} index={index} assets={assets} brand={brand} px={76} label={l.label} /></span>
              <span className="mt-1 block text-[11px] leading-tight">{l.label}</span>
            </button>
          ))}
        </div>
      </Field>
      {free ? <ArrangePanel {...{ d, set, index, chosen, onChoose, onAnew }} /> : <>
      <Field label="Colours">
        <div className="flex flex-wrap gap-2">
          {TONES.map((t) => { const c = theme(t, brand); return (
            <button key={t} type="button" aria-pressed={d.tone === t && !own.ground} aria-label={t === "brand" ? "Your colours" : t} title={t === "brand" ? "Your colours" : t[0].toUpperCase() + t.slice(1)} onClick={() => set((o) => ({ ...o, tone: t, style: { ...(o.style ?? PLAIN), ground: "", accent: "" } }))} className={cn("relative size-9 overflow-hidden rounded-full border shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2", d.tone === t && !own.ground && "ring-2 ring-brand ring-offset-2 ring-offset-card")} style={{ background: `linear-gradient(135deg, ${c.bg} 55%, ${c.accent} 55%)` }}>
              {t === "brand" && <span className="absolute inset-0 flex items-center justify-center text-[9px] font-bold" style={{ color: c.ink }}>You</span>}
            </button>); })}
          {([["ground", "Own colour behind the words", now.bg], ["accent", "Own colour for number and button", now.accent]] as const).map(([k, label, c]) => (
            <label key={k} title={label} className={cn("relative flex size-9 cursor-pointer items-center justify-center rounded-full border-2 border-dashed", own[k] && "border-solid border-brand")}>
              <span className="size-5 rounded-full border" style={{ background: c }} />
              <input type="color" aria-label={label} value={c} onChange={(e) => style({ [k]: e.target.value }, k)} className="absolute inset-0 cursor-pointer opacity-0" />
            </label>
          ))}
        </div>
      </Field>
      <div className="grid gap-4 min-[420px]:grid-cols-2">
        <Field label="Letters"><Segmented aria-label="Letters" value={own.letters} onChange={(x) => style({ letters: x })} options={[{ value: "auto", label: "Usual" }, { value: "modern", label: "Plain" }, { value: "classic", label: "Classic" }]} /></Field>
        <Field label="Size of the headline" aside={<span className="tabular text-xs text-muted-foreground">{Math.round(own.headline_size * 100)}%</span>}><Slider aria-label="Size of the headline" min={0.6} max={1.6} step={0.05} value={[own.headline_size]} onValueChange={([x]) => style({ headline_size: x }, "size")} className="py-1.5" /></Field>
      </div>
      {!!d.scenes[index].drawings?.length && (
        <Field label="Drawings" hint={d.kind === "video" ? undefined : "Drag a drawing on the picture to move it."}>
          <div className="space-y-2">{d.scenes[index].drawings.map((o, i) => (
            <div key={i} className="flex items-center gap-3 rounded-lg border px-3 py-1.5 text-sm"><span className="w-24 truncate">{o.name}</span>
              <Slider aria-label={`Size of ${o.name}`} min={0.05} max={0.8} step={0.01} value={[o.size]} onValueChange={([x]) => set(setDrawing(index, i, { size: x }), `dr-${i}`)} />
              <Button type="button" size="icon-xs" variant="ghost" aria-label={`Remove ${o.name}`} onClick={() => set((q) => setScene(index, { drawings: q.scenes[index].drawings?.filter((_, n) => n !== i) })(q))}><X /></Button></div>))}</div>
        </Field>
      )}
      </>}
      <Field label="Shape" hint={FORMATS.find((f) => f.value === d.format)?.hint}><Select aria-label="Shape" value={d.format} onChange={(f) => f && onShape(f as Design["format"])} options={FORMATS.map((f) => ({ value: f.value, label: f.label }))} /></Field>
      <Field label="Sent by" htmlFor="lo-sender" hint={d.sender ? "Another name than yours: your logo, phone and RERA number are left out." : undefined}><Input id="lo-sender" value={d.sender ?? ""} placeholder={brand.company || "Your company"} maxLength={80} onChange={(e) => set((o) => ({ ...o, sender: e.target.value || undefined }), "sender")} /></Field>
      <div className="space-y-3 rounded-xl border p-3.5">{show("phone", "Phone number", !!brand.phone)}{show("website", "Website", !!brand.website)}{show("rera", "RERA number", !!brand.rera)}</div>
    </div>
  );
}

const MOVES: { value: Move; label: string }[] = [{ value: "closer", label: "Come closer" }, { value: "away", label: "Go back" }, { value: "left", label: "To the left" }, { value: "right", label: "To the right" }, { value: "up", label: "Upwards" }];

export function PhotoPanel({ d, set, index }: PanelProps) {
  const s = d.scenes[index], on = useTargets().data?.pictures;
  const [open, setOpen] = React.useState(false);
  const [film, setFilm] = React.useState(false);
  const focus = (e: React.PointerEvent<HTMLButtonElement>) => {
    const b = e.currentTarget.getBoundingClientRect(), k = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 100) / 100;
    set(setScene(index, { focus: { x: k((e.clientX - b.left) / b.width), y: k((e.clientY - b.top) / b.height) } }), `${s.id}-focus`);
  };
  return (
    <div className="space-y-4">
      {s.photo && !s.clip ? (
        <Field label="Photo" hint="Tap the most important place. It stays visible in every shape.">
          <button type="button" aria-label="Choose the most important place" onPointerDown={focus} className="relative block w-full cursor-crosshair touch-none overflow-hidden rounded-xl bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <Thumb photo={s.photo} className="h-auto" />
            <span className="absolute size-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-white/25 shadow-[0_0_0_1.5px_rgb(0_0_0/.5)]" style={{ left: `${s.focus.x * 100}%`, top: `${s.focus.y * 100}%` }} />
          </button>
        </Field>
      ) : <p className="flex items-center gap-2 rounded-xl bg-muted/60 p-3 text-[13px]">{s.clip ? <><Film className="size-4" /> A film clip plays here.</> : "There is no photo here."}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}><Images /> {s.photo ? "Another photo" : "Choose a photo"}</Button>
        {s.clip && <Button type="button" variant="outline" size="sm" onClick={() => set(setScene(index, { clip: null }))}>Photo instead of the clip</Button>}
        {s.photo && !s.clip && <Button type="button" variant="ghost" size="sm" onClick={() => set(setScene(index, { photo: null }))}><X /> No photo</Button>}
      </div>
      {d.kind === "video" && (
        <>
          <Field label="Camera"><Select aria-label="Camera" value={s.move} disabled={!!s.clip} onChange={(m) => set(setScene(index, { move: (m as Move) ?? "closer" }))} options={MOVES} /></Field>
          <Field label="Length of this scene" aside={<span className="tabular text-xs text-muted-foreground">{s.seconds.toFixed(1)} s</span>}><Slider aria-label="Length of this scene" min={2} max={10} step={0.5} value={[s.seconds]} onValueChange={([x]) => set(setScene(index, { seconds: x }), `${s.id}-sec`)} className="py-1.5" /></Field>
          {s.making ? <p className="flex items-center gap-2 rounded-xl bg-info-soft p-3 text-[13px] text-info-soft-foreground"><RefreshCw className="size-4 animate-spin" /> The film clip is being made. This takes a few minutes; it appears here by itself.</p>
            : film ? (on === false ? <NotConnected>Moving film clips need a Google key of your company, about ₹9 per second. An admin adds it once under Set up.</NotConnected> : <ClipForm d={d} s={s} index={index} set={set} onDone={() => setFilm(false)} />)
            : <Button type="button" variant="soft" size="sm" onClick={() => setFilm(true)}><Sparkles /> Make it a moving film clip</Button>}
        </>
      )}
      {open && <PhotoDialog open clips={d.kind === "video"} format={d.format} chosen={s.photo ? [s.photo] : []} prompt={s.prompt} base={s.photo} onClose={() => setOpen(false)} onChoose={([p], clip) => { set(setScene(index, clip ? { clip: { media: clip.id, ai: clip.origin === "ai" }, seconds: Math.min(10, Math.max(2, Math.round((clip.seconds ?? 4) * 2) / 2)) } : { photo: p, clip: null, focus: { x: 0.5, y: 0.5 } })); setOpen(false); }} />}
    </div>
  );
}
function ClipForm({ d, s, index, set, onDone }: { d: Design; s: Scene; index: number; set: SetDesign; onDone: () => void }) {
  const [prompt, setPrompt] = React.useState(s.prompt);
  const own = s.photo && "media" in s.photo ? s.photo.media : undefined, secs = Math.min(10, Math.max(3, Math.ceil(s.seconds)));
  const make = useAct(() => studio.clip({ prompt, format: d.format, base: own, seconds: secs }), { then: (m) => { set(setScene(index, { making: m.id })); onDone(); } });
  return (
    <div className="space-y-3 rounded-xl border p-3.5">
      <Field label="What happens in the clip?" htmlFor="clip-prompt" hint={own ? "It starts from your photo." : undefined}><Textarea id="clip-prompt" value={prompt} maxLength={1500} onChange={(e) => setPrompt(e.target.value)} /></Field>
      <p className="text-xs text-muted-foreground">{secs} seconds, about ₹{secs * 9} at Google. It carries the label &quot;AI-generated&quot;.</p>
      <div className="flex gap-2"><Button type="button" size="sm" loading={make.isPending} disabled={prompt.trim().length < 3} onClick={() => make.mutate(undefined)}>Make the clip</Button><Button type="button" size="sm" variant="ghost" onClick={onDone}>Cancel</Button></div>
    </div>
  );
}

const VOICE_NAME: Record<string, string> = { priya: "Priya, woman", kavitha: "Kavitha, woman", ritu: "Ritu, woman", shreya: "Shreya, woman", shubh: "Shubh, man", rahul: "Rahul, man", vijay: "Vijay, man", aditya: "Aditya, man" };
export const voiceOld = (d: Design, s: Scene) => !!s.voice.trim() && (s.spoken?.text !== s.voice.trim() || s.spoken.speaker !== d.speaker);

export function SoundPanel({ d, set }: PanelProps) {
  const t = useTargets().data, q = useQueryClient();
  const [left, setLeft] = React.useState(0);
  const todo = d.scenes.filter((s) => voiceOld(d, s)), spoken = d.scenes.some((s) => s.spoken);
  const speak = async () => {
    setLeft(todo.length);
    try {
      for (const s of todo) {
        const text = s.voice.trim(), speaker = d.speaker;
        const { id } = await studio.voice({ text, language: d.language, speaker });
        set((o) => ({ ...o, scenes: o.scenes.map((x) => (x.id === s.id ? { ...x, spoken: { id, text, speaker } } : x)) }), "voices");
        setLeft((n) => n - 1);
      }
      toast.success("The voice is ready. Press play.");
    } catch (e) { toast.error(errorMessage(e)); }
    setLeft(0);
    void q.invalidateQueries({ queryKey: sk.targets });
  };
  return (
    <div className="space-y-5">
      <Field label="Music" hint="Composed by this software, so no network can block your video for it."><Segmented aria-label="Music" className="w-full [&>*]:flex-1 [&>*]:justify-center" value={d.music} onChange={(m) => set((o) => ({ ...o, music: m }))} options={MUSIC} /></Field>
      <div className="space-y-3">
        <Field label={`Voice in ${d.language}`} hint="What it says stands under Text, scene by scene."><Select aria-label="Voice" value={d.speaker} onChange={(v) => set((o) => ({ ...o, speaker: v ?? "priya" }))} options={(t?.speakers ?? ["priya"]).map((v) => ({ value: v, label: VOICE_NAME[v] ?? v }))} /></Field>
        {d.language === "Assamese" ? <p className="text-[13px] text-muted-foreground">There is no Assamese voice yet. The video works with music and words.</p>
          : t && !t.voice ? <NotConnected>A speaking voice needs a Sarvam AI key, about ₹1 per video. Without it the video has music and words.</NotConnected>
          : (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" disabled={!todo.length} loading={left > 0} onClick={() => void speak()}>{!left && <Mic />} {left ? `${left} to go` : todo.length ? (spoken ? "Make the changed voices again" : "Make the voice") : "The voice is ready"}</Button>
              {spoken && !left && <Button type="button" size="sm" variant="ghost" onClick={() => set((o) => ({ ...o, scenes: o.scenes.map((s) => ({ ...s, spoken: null })) }))}>No voice</Button>}
            </div>
          )}
      </div>
    </div>
  );
}

export function PostPanel({ d, set }: PanelProps) {
  const [tag, setTag] = React.useState("");
  const add = () => { const l = tag.split(/[\s,#]+/).filter(Boolean); if (l.length) set((o) => ({ ...o, hashtags: [...new Set([...o.hashtags, ...l])].slice(0, 30) })); setTag(""); };
  const long = d.caption.length + d.hashtags.join(" #").length;
  return (
    <div className="space-y-4">
      <Field label="Text of the post" htmlFor="po-caption" aside={<span className={cn("tabular text-xs", long > 2200 ? "text-danger" : "text-muted-foreground")}>{long} of 2,200</span>}><Textarea id="po-caption" value={d.caption} maxLength={5000} onChange={(e) => set((o) => ({ ...o, caption: e.target.value }), "caption")} className="min-h-52 leading-relaxed" /></Field>
      {d.captionMeaning && <details className="rounded-xl bg-muted/60 p-3 text-[13px]"><summary className="cursor-pointer text-xs font-medium text-muted-foreground">In English</summary><p className="mt-1.5 whitespace-pre-wrap">{d.captionMeaning}</p></details>}
      <Field label="Hashtags" htmlFor="po-tag">
        <div className="flex flex-wrap gap-1.5">{d.hashtags.map((h) => <span key={h} className="inline-flex items-center gap-1 rounded-full bg-muted py-0.5 pl-2.5 pr-1 text-xs">#{h}<button type="button" aria-label={`Remove ${h}`} className="rounded-full p-0.5 hover:bg-accent" onClick={() => set((o) => ({ ...o, hashtags: o.hashtags.filter((x) => x !== h) }))}><X className="size-3" /></button></span>)}</div>
        <Input id="po-tag" value={tag} placeholder="Add a hashtag and press Enter" onChange={(e) => setTag(e.target.value)} onBlur={add} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
      </Field>
      <Field label="Description for blind people" htmlFor="po-alt"><Textarea id="po-alt" value={d.alt} maxLength={900} onChange={(e) => set((o) => ({ ...o, alt: e.target.value }), "alt")} className="min-h-14" /></Field>
    </div>
  );
}

/** The first design and its other suggestions; the order never jumps. */
export function Versions({ d, set, brand, assets }: Omit<PanelProps, "index">) {
  if (!d.others.length) return null;
  const all = [{ v: d as Design, i: -1 }, ...d.others.map((o, i) => ({ v: { ...d, style: PLAIN, plain: false, ...o }, i }))].sort((a, b) => a.v.name.localeCompare(b.v.name));
  return (
    <div className="flex justify-center gap-3" role="group" aria-label="Suggestions">
      {all.map(({ v, i }) => (
        <button key={v.name + i} type="button" aria-pressed={i < 0} onClick={() => i >= 0 && set((o) => { const { name, look, tone, music, style, scenes, idea, plain } = o; return { ...o, style: PLAIN, plain: false, ...o.others[i], others: o.others.map((x, n) => (n === i ? { name, look, tone, music, style, scenes, idea, plain } : x)) }; })} className="group w-24 text-center focus-visible:outline-none">
          <span className={cn("relative block overflow-hidden rounded-lg border transition group-focus-visible:ring-2 group-focus-visible:ring-ring", i < 0 ? "ring-3 ring-brand" : "opacity-80 group-hover:opacity-100")}><Stage design={{ ...v, format: (!v.plain && artShape(v, d.format)) || d.format }} index={0} assets={assets} brand={brand} px={96} label={v.name} />{i < 0 && <Check className="absolute right-1 top-1 size-4 rounded-full bg-brand p-0.5 text-brand-foreground" strokeWidth={3} />}</span>
          <span className="mt-1 block truncate text-[11px] text-muted-foreground">{v.name}</span>
        </button>
      ))}
    </div>
  );
}
