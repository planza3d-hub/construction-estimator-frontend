"use client";
import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Ban, Check, CheckCircle2, ChevronRight, CircleAlert, Copy, ExternalLink, Eye, FileText, Hourglass, Loader2, MessageCircle, MessageSquarePlus, PenLine, Printer, RotateCcw, Search, Send, Trash2, Undo2, Upload, X } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatDateTime, formatINR, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { docs } from "@/lib/documents/api";
import { ITSELF, fieldName, inputOf, partyKey } from "@/lib/documents/fields";
import { toBlocks } from "@/lib/documents/html";
import { useDocsDo, useOwnClauses, useVersions } from "@/lib/documents/hooks";
import { CHECK_WITH, KINDS } from "@/lib/documents/kinds";
import { COVERS, FOOTS, HEADS } from "@/lib/documents/looks";
import { CLAUSES } from "@/lib/documents/templates";
import type { CoverStyle, DocData, FootStyle, HeadStyle, Slot, Version } from "@/lib/documents/types";
import { useParties } from "@/lib/works/hooks";
import { whatsapp } from "@/lib/works/words";
import { copy } from "@/components/marketing/bits";
import { onlyHere } from "@/components/works/customer-link";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/combobox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { insertBlocks, useDesk, type PagePart } from "./desk-context";
import { goTo } from "./live";
import { KindPick, PictureField, ProjectPick, StatusBadge, pickFile, upload } from "./pick";
import { SignPad } from "./sign-pad";
import { Mini } from "./static";

const Group = ({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) => <section className="space-y-3 border-b pb-5 last:border-0"><div className="flex items-center justify-between"><h3 className="text-[13px] font-semibold">{title}</h3>{aside}</div>{children}</section>;

// ---------------------------------------------------------------- fill in

export function FillPanel() {
  const d = useDesk();
  const other = partyKey(d.kind) === "party.name";
  const parties = useParties().data ?? [];
  const list = React.useRef<HTMLDivElement>(null);
  const keys = d.keys.filter((k) => !ITSELF.has(k)), ours = keys.filter((k) => k.startsWith("company.")), rest = keys.filter((k) => !k.startsWith("company."));
  // open ones first, but a line does not jump away while it is being filled in
  const [order, setOrder] = React.useState<string[]>(() => [...rest.filter((k) => !d.values[k]), ...rest.filter((k) => d.values[k])]);
  const fresh = rest.filter((k) => !order.includes(k));
  if (fresh.length) setOrder([...fresh, ...order]);
  React.useEffect(() => { if (!d.field) return; const e = list.current?.querySelector<HTMLElement>(`[data-key="${CSS.escape(d.field)}"] :is(input,textarea)`); e?.focus(); e?.scrollIntoView({ block: "center" }); }, [d.field]);
  const line = (k: string) => {
    const t = inputOf(k), v = d.values[k] ?? "", id = `f-${k}`, iso = /^\d{4}-\d{2}-\d{2}$/.test(v);
    const p = { id, value: v, disabled: !d.edit, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => d.setField(k, e.target.value) };
    return (
      <div key={k} data-key={k}>
        <Field label={<span className="inline-flex items-center gap-1.5">{!v && <span className="size-1.5 rounded-full bg-[#e0a800]" title="Still open" />}{fieldName(k)}</span>} htmlFor={id}>
          {t === "long" ? <Textarea {...p} className="min-h-16" /> : t === "date" && (!v || iso) ? <Input {...p} type="date" /> : <Input {...p} inputMode={t === "number" || t === "money" ? "decimal" : undefined} />}
        </Field>
      </div>
    );
  };
  return (
    <div ref={list} className="space-y-5">
      <Group title="This document is">
        <Field label="Kind" htmlFor="fp-k"><fieldset disabled={!d.edit}><KindPick id="fp-k" value={d.kind} onChange={d.setKind} /></fieldset></Field>
        {d.edit && <Field label="Project" htmlFor="fp-p"><ProjectPick id="fp-p" value={d.source.project?.id ?? null} onChange={d.setProject} /></Field>}
        {d.edit && other && parties.length > 0 && <Field label={KINDS[d.kind].party} htmlFor="fp-w" hint="Fills in name, phone, GSTIN and PAN."><Combobox id="fp-w" value={d.values["party.name"] ?? ""} placeholder="Pick from your contractors" onChange={(n) => { const p = parties.find((x) => x.name === n); if (p) d.setParty(p); }} items={parties.map((p) => ({ value: p.name, label: p.name, hint: p.trade }))} /></Field>}
      </Group>
      {rest.length > 0 && <Group title={d.missing.length ? `Fill in (${d.missing.length} open)` : "All filled in"}><div className="space-y-3">{order.filter((k) => rest.includes(k)).map(line)}</div></Group>}
      {ours.length > 0 && (
        <Group title="Your company" aside={<button type="button" onClick={d.letterhead} className="text-xs font-medium text-muted-foreground hover:underline">Change</button>}>
          <dl className="space-y-1.5 text-[13px]">{ours.map((k) => <div key={k} className="flex gap-3"><dt className="w-28 shrink-0 text-muted-foreground">{fieldName(k).replace(/^Company /, "").replace(/^./, (x) => x.toUpperCase())}</dt><dd className="min-w-0 whitespace-pre-line break-words">{d.values[k] || <button type="button" onClick={d.letterhead} className="text-[#8a6500] hover:underline dark:text-brand">Add it</button>}</dd></div>)}</dl>
        </Group>
      )}
      {!keys.length && <p className="text-sm text-muted-foreground">There are no fields in this document. Put them in under Insert → Field.</p>}
    </div>
  );
}

// ---------------------------------------------------------------- page design

const PHOTOS = ["terrace", "living", "kitchen", "stair", "dining", "bedroom", "pool", "marble", "bath", "concrete", "frame", "taupe", "mauve", "noir"];
const photo = (n: string, w = 1600) => `/welcome/4k/${n}-${w}.webp`;
export function PagePanel() {
  const { page, setPage, edit, part, letterhead, kind } = useDesk();
  const box = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => { box.current?.querySelector(`[data-part="${part}"]`)?.scrollIntoView({ block: "start" }); }, [part]);
  const [busy, setBusy] = React.useState(false);
  const cover = page.cover;
  const P = ({ name, children }: { name: PagePart; children: React.ReactNode }) => <div data-part={name} className="scroll-mt-2">{children}</div>;
  const own = () => pickFile("image/png,image/jpeg,image/webp", false, ([f]) => { if (!f || !cover) return; setBusy(true); upload(f, f.name, 2400).then((image) => setPage({ cover: { ...cover, image } }), (e) => toast.error(errorMessage(e))).finally(() => setBusy(false)); });
  return (
    <fieldset disabled={!edit}>
      <div ref={box} className="space-y-5">
        {P({ name: "head", children: (
          <Group title="Letterhead" aside={<button type="button" onClick={letterhead} className="text-xs font-medium text-muted-foreground hover:underline">Company details</button>}>
            <div className="grid grid-cols-2 gap-2">{(Object.entries(HEADS) as [HeadStyle, string][]).map(([k, n]) => <Choice key={k} on={page.head.style === k} onClick={() => setPage({ head: { ...page.head, style: k } })}>{n}</Choice>)}</div>
            {page.head.style === "picture" && <PictureField wide label="Your letterhead" hint="The top strip of your printed letterhead, as wide as the page." value={page.head.image} onChange={(image) => setPage({ head: { ...page.head, image } })} />}
            {page.head.style !== "none" && <label className="flex items-center gap-2.5 text-[13px]"><Checkbox checked={page.head.first} onCheckedChange={(v) => setPage({ head: { ...page.head, first: v === true } })} /> Large only on the first page</label>}
          </Group>
        ) })}
        {P({ name: "foot", children: (
          <Group title="Foot of the page">
            <div className="grid grid-cols-2 gap-2">{(Object.entries(FOOTS) as [FootStyle, string][]).map(([k, n]) => <Choice key={k} on={page.foot.style === k} onClick={() => setPage({ foot: { ...page.foot, style: k } })}>{n}</Choice>)}</div>
            {page.foot.style === "picture" && <PictureField wide label="Your foot" value={page.foot.image} onChange={(image) => setPage({ foot: { ...page.foot, image } })} />}
            {page.foot.style !== "none" && <Field label="Text" htmlFor="pp-ft"><Textarea id="pp-ft" className="min-h-14" maxLength={400} value={page.foot.text} onChange={(e) => setPage({ foot: { ...page.foot, text: e.target.value } })} /></Field>}
            <label className="flex items-center gap-2.5 text-[13px]"><Checkbox checked={page.foot.pages} onCheckedChange={(v) => setPage({ foot: { ...page.foot, pages: v === true } })} /> Page numbers</label>
          </Group>
        ) })}
        {P({ name: "cover", children: (
          <Group title="Cover page" aside={<Switch aria-label="Cover page" checked={!!cover} onCheckedChange={(on) => setPage({ cover: on ? { style: "photo", title: KINDS[kind].name, sub: "{{project.name}}\n{{client.name}}", image: photo("terrace") } : null })} />}>
            {cover ? (
              <>
                <div className="grid grid-cols-2 gap-2">{(Object.entries(COVERS) as [CoverStyle, string][]).map(([k, n]) => <Choice key={k} on={cover.style === k} onClick={() => setPage({ cover: { ...cover, style: k } })}>{n}</Choice>)}</div>
                <Field label="Title" htmlFor="pp-ct"><Textarea id="pp-ct" className="min-h-14" maxLength={200} value={cover.title} onChange={(e) => setPage({ cover: { ...cover, title: e.target.value } })} /></Field>
                <Field label="Below the title" htmlFor="pp-cs" hint="{{client.name}} and other fields fill themselves in."><Textarea id="pp-cs" className="min-h-16" maxLength={400} value={cover.sub} onChange={(e) => setPage({ cover: { ...cover, sub: e.target.value } })} /></Field>
                {cover.style !== "frame" && (
                  <div className="grid grid-cols-4 gap-1.5">
                    <button type="button" onClick={own} aria-label="Your own photo" className="flex aspect-square items-center justify-center rounded-md border border-dashed hover:border-ring">{busy ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}</button>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {PHOTOS.map((n) => <button key={n} type="button" aria-label={`Photo ${n}`} aria-pressed={cover.image === photo(n)} onClick={() => setPage({ cover: { ...cover, image: photo(n) } })} className={cn("aspect-square overflow-hidden rounded-md", cover.image === photo(n) && "ring-2 ring-foreground ring-offset-2 ring-offset-card")}><img src={photo(n, 960)} alt="" loading="lazy" className="size-full object-cover" /></button>)}
                  </div>
                )}
              </>
            ) : <p className="text-xs text-muted-foreground">A first page with a photo and a title, for proposals and agreements.</p>}
          </Group>
        ) })}
        {P({ name: "mark", children: (
          <Group title="Watermark">
            <div className="flex flex-wrap gap-1.5">{["", "DRAFT", "COPY", "CONFIDENTIAL", "PAID", "CANCELLED"].map((m) => <Choice key={m} on={page.mark === m} onClick={() => setPage({ mark: m })}>{m || "None"}</Choice>)}</div>
            <Input aria-label="Own watermark" maxLength={30} placeholder="Your own words" value={page.mark} onChange={(e) => setPage({ mark: e.target.value })} />
          </Group>
        ) })}
      </div>
    </fieldset>
  );
}
const Choice = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) => <button type="button" aria-pressed={on} onClick={onClick} className={cn("rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition hover:border-foreground/40", on && "border-foreground bg-primary-soft text-primary-soft-foreground")}>{children}</button>;

// ---------------------------------------------------------------- outline

export function OutlinePanel() {
  const { editor, live } = useDesk();
  const [, again] = React.useReducer((n: number) => n + 1, 0);
  React.useEffect(() => live?.watch(again), [live]);
  const list = live?.headings.filter((h) => h.text) ?? [];
  if (!list.length) return <p className="text-sm text-muted-foreground">Headings of the document are listed here. Make one with Home → Style.</p>;
  return <ul className="-mx-2">{list.map((h, i) => <li key={i}><button type="button" onClick={() => editor && goTo(editor, h.pos)} className="flex w-full items-baseline gap-2 rounded-md px-2 py-1.5 text-left text-[13px] hover:bg-accent" style={{ paddingLeft: 8 + (h.level - 1) * 14 }}><span className={cn("flex-1", h.level === 1 && "font-semibold")}>{h.text}</span><span className="tabular text-xs text-muted-foreground">{h.page}</span></button></li>)}</ul>;
}

// ---------------------------------------------------------------- clauses

export function ClausesPanel() {
  const { editor, edit } = useDesk();
  const [q, setQ] = React.useState("");
  const [save, setSave] = React.useState<{ name: string; topic: string } | null>(null);
  const own = useOwnClauses().data ?? [];
  const { user } = useAuth();
  const add = useDocsDo(docs.addClause, { done: "Kept in your library", then: () => setSave(null) });
  const del = useDocsDo(docs.deleteClause, { done: "Removed from the library" });
  const fits = (t: string) => t.toLowerCase().includes(q.trim().toLowerCase());
  const topics = [...new Set([...own.map((c) => c.topic), ...CLAUSES.map((c) => c.topic)])];
  const [open, setOpen] = React.useState<string | null>(null);
  const keep = () => {
    if (!editor || !save) return;
    const { $from, $to } = editor.state.selection;
    const content: unknown[] = [];
    editor.state.doc.nodesBetween($from.start(1) - 1, $to.end(1), (n, _p, parent) => { if (parent === editor.state.doc) content.push(n.toJSON()); return false; });
    add.mutate({ ...save, content: content as never });
  };
  return (
    <div className="space-y-4">
      <div className="relative"><Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input aria-label="Search clauses" className="pl-9" placeholder="Retention, delay, disputes…" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      {edit && (save ? (
        <form className="space-y-2 rounded-xl border p-3" onSubmit={(e) => { e.preventDefault(); keep(); }}>
          <p className="text-xs text-muted-foreground">Keeps the paragraphs you have marked.</p>
          <Input aria-label="Name" autoFocus placeholder="Name of the clause" maxLength={120} value={save.name} onChange={(e) => setSave({ ...save, name: e.target.value })} />
          <Input aria-label="Topic" list="topics" placeholder="Topic" maxLength={60} value={save.topic} onChange={(e) => setSave({ ...save, topic: e.target.value })} /><datalist id="topics">{topics.map((t) => <option key={t}>{t}</option>)}</datalist>
          <div className="flex justify-end gap-2"><Button type="button" size="sm" variant="ghost" onClick={() => setSave(null)}>Cancel</Button><Button type="submit" size="sm" loading={add.isPending} disabled={!save.name.trim() || !save.topic.trim()}>Keep</Button></div>
        </form>
      ) : <Button size="sm" variant="outline" className="w-full" onClick={() => setSave({ name: "", topic: "Your own" })}>Keep the marked text as a clause</Button>)}
      {topics.map((t) => {
        const list = [...own.filter((c) => c.topic === t && fits(`${c.name} ${c.topic}`)).map((c) => ({ id: c.id, name: c.name, blocks: c.content, own: c })), ...CLAUSES.filter((c) => c.topic === t && fits(`${c.name} ${c.topic} ${c.html}`)).map((c) => ({ id: c.name, name: c.name, blocks: toBlocks(c.html), own: null }))];
        return list.length ? (
          <div key={t}><h3 className="mb-1 text-xs font-semibold text-muted-foreground">{t}</h3>
            <ul className="space-y-1">{list.map((c) => (
              <li key={c.id} className="rounded-lg border">
                <button type="button" aria-expanded={open === c.id} onClick={() => setOpen(open === c.id ? null : c.id)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-[13px] font-medium"><ChevronRight className={cn("size-3.5 transition", open === c.id && "rotate-90")} />{c.name}</button>
                {open === c.id && <div className="space-y-2.5 px-3 pb-3"><p className="text-xs leading-relaxed text-muted-foreground">{c.blocks.map(words).join(" ")}</p><div className="flex gap-2"><Button size="xs" disabled={!edit} onClick={() => editor && insertBlocks(editor, c.blocks)}>Put it in</Button>{c.own && (c.own.by_name === user?.name || user?.role === "admin") && <Button size="xs" variant="ghost" onClick={() => del.mutate(c.id)}><Trash2 /> Remove</Button>}</div></div>}
              </li>
            ))}</ul>
          </div>
        ) : null;
      })}
    </div>
  );
}
const words = (n: import("@tiptap/core").JSONContent): string => (n.type === "field" ? `[${fieldName(String(n.attrs?.key))}]` : (n.text ?? (n.content ?? []).map(words).join(n.type === "paragraph" ? "" : " ")));

// ---------------------------------------------------------------- remarks

export function RemarksPanel() {
  const { editor, remarks, setRemarks, edit, cue } = useDesk();
  const { user } = useAuth();
  const [text, setText] = React.useState("");
  const [shut, setShut] = React.useState(0);
  const on = edit && cue?.what === "remark" && cue.n !== shut;
  const quote = (id: string) => { let t = "", at = -1; editor?.state.doc.descendants((n, pos) => { if (n.isText && n.marks.some((m) => m.type.name === "remark" && m.attrs.id === id)) { t += n.text; if (at < 0) at = pos; } }); return { t, at }; };
  const unmark = (id: string) => { if (!editor) return; const tr = editor.state.tr, m = editor.schema.marks.remark; editor.state.doc.descendants((n, pos) => { const x = n.marks.find((k) => k.type === m && k.attrs.id === id); if (x) tr.removeMark(pos, pos + n.nodeSize, x); }); editor.view.dispatch(tr); };
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editor || editor.state.selection.empty) return void toast.info("Mark the text the remark is about first.");
    const id = crypto.randomUUID().slice(0, 8);
    editor.chain().setMark("remark", { id }).run();
    setRemarks([...remarks, { id, text: text.trim(), by: user?.name ?? "", at: new Date().toISOString() }]);
    setText(""); setShut(cue!.n);
  };
  return (
    <div className="space-y-3">
      {on && <form onSubmit={add} className="space-y-2 rounded-xl border p-3"><Textarea aria-label="Remark" autoFocus className="min-h-16" maxLength={1000} placeholder="What should your colleague know?" value={text} onChange={(e) => setText(e.target.value)} /><div className="flex justify-end gap-2"><Button type="button" size="sm" variant="ghost" onClick={() => setShut(cue!.n)}>Cancel</Button><Button type="submit" size="sm" disabled={!text.trim()}><MessageSquarePlus /> Add</Button></div></form>}
      {!remarks.length && !on && <p className="text-sm text-muted-foreground">Mark some text and choose Review → Remark. Remarks are for your team only: they are never printed or sent.</p>}
      {[...remarks].sort((a, b) => Number(!!a.done) - Number(!!b.done)).map((r) => { const q = quote(r.id); return (
        <article key={r.id} className={cn("rounded-xl border p-3 text-[13px]", r.done && "opacity-55")}>
          {q.t && <button type="button" onClick={() => editor && goTo(editor, q.at)} className="mb-1.5 line-clamp-2 border-l-2 border-brand pl-2 text-left text-xs text-muted-foreground hover:text-foreground">{q.t}</button>}
          <p className="whitespace-pre-line">{r.text}</p>
          <div className="mt-2 flex items-center gap-1 text-[11px] text-muted-foreground"><span className="flex-1">{r.by}, {formatRelative(r.at)}</span>{edit && <><Button size="icon-xs" variant="ghost" aria-label={r.done ? "Open again" : "Done"} onClick={() => setRemarks(remarks.map((x) => (x.id === r.id ? { ...x, done: !x.done } : x)))}>{r.done ? <Undo2 /> : <Check />}</Button><Button size="icon-xs" variant="ghost" aria-label="Delete the remark" onClick={() => { unmark(r.id); setRemarks(remarks.filter((x) => x.id !== r.id)); }}><Trash2 /></Button></>}</div>
        </article>
      ); })}
    </div>
  );
}

// ---------------------------------------------------------------- versions

export function VersionsPanel({ onBring }: { onBring: (d: DocData) => void }) {
  const { doc, edit, save } = useDesk();
  const list = useVersions(doc.id);
  const [name, setName] = React.useState("");
  const [look, setLook] = React.useState<Version | null>(null);
  const keep = useDocsDo(async (n: string) => { await save(); await docs.keep(doc.id, n); }, { done: "Version kept", then: () => setName("") });
  const old = useQuery({ queryKey: ["docs", "version", look?.id ?? ""], queryFn: () => docs.version(look!.id), enabled: !!look, staleTime: Infinity });
  return (
    <div className="space-y-4">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); keep.mutate(name.trim()); }}><Input aria-label="Name of this version" placeholder="Name, e.g. sent to Mr Rao" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /><Button type="submit" variant="outline" loading={keep.isPending} disabled={!name.trim()}>Keep</Button></form>
      <p className="text-xs text-muted-foreground">Older states are kept by themselves while you write.</p>
      {list.data?.length === 0 && <p className="text-sm text-muted-foreground">No older state yet.</p>}
      <ul className="-mx-2">{list.data?.map((v) => <li key={v.id}><button type="button" onClick={() => setLook(v)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-accent"><span className="min-w-0 flex-1"><span className={cn("block truncate text-[13px]", v.name && "font-semibold")}>{v.name || formatDateTime(v.created_at)}</span><span className="block truncate text-xs text-muted-foreground">{v.name ? `${formatDateTime(v.created_at)}, ` : ""}{v.by_name}</span></span><Eye className="size-4 text-muted-foreground" /></button></li>)}</ul>
      <Dialog open={!!look} onOpenChange={(o) => !o && setLook(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>{look?.name || "Older state"}</DialogTitle><DialogDescription>{look && `${formatDateTime(look.created_at)}, ${look.by_name}`}</DialogDescription></DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto rounded-lg bg-muted p-5">{old.data ? <Mini title={look?.title ?? ""} data={old.data} className="shadow-lg" /> : <Loader2 className="mx-auto my-20 size-5 animate-spin" />}</div>
          <DialogFooter><Button variant="outline" onClick={() => setLook(null)}>Close</Button>{edit && <Button disabled={!old.data} onClick={() => { onBring(old.data!); setLook(null); }}><RotateCcw /> Bring it back</Button>}</DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ---------------------------------------------------------------- finish, send, sign

const HAPPENED: Record<string, string> = { made: "Made", asked: "Asked for approval", sent_back: "Taken back or sent back", finished: "Finished", approved: "Approved", sent: "Marked as sent", reopened: "Opened again to change", cancelled: "Cancelled", link_on: "Link made", link_off: "Link closed", opened: "Opened for the first time by the other side", signed: "Signed", signed_all: "Signed, now complete", unsigned: "Signature taken back", deleted: "Moved to the bin", restored: "Taken out of the bin", declined: "Asked for a change" };
export const signUrl = (key: string | null) => (key && typeof window !== "undefined" ? `${process.env.NEXT_PUBLIC_APP_URL || window.location.origin}/sign/${key}` : "");
export const slotsOf = (d: DocData): Slot[] => { const out: Slot[] = []; const walk = (n: import("@tiptap/core").JSONContent) => { if (n.type === "signs") out.push(...((n.attrs?.slots as Slot[]) ?? [])); n.content?.forEach(walk); }; walk(d.content); return out; };

export function SendPanel() {
  const d = useDesk(), { doc, can } = d;
  const { user } = useAuth();
  const admin = user?.role === "admin";
  const ask = !!d.company?.approval && doc.guard !== "open" && !admin;
  const [note, setNote] = React.useState("");
  const [sure, setSure] = React.useState<"finish" | "reopen" | "cancel" | null>(null);
  const [sign, setSign] = React.useState<Slot | null>(null);
  const [phone, setPhone] = React.useState(doc.share_phone || d.values[partyKey(d.kind) === "client.name" ? "client.phone" : "party.phone"] || "");
  const step = useDocsDo(async (s: Parameters<typeof docs.step>[1]) => { if (doc.status === "draft" && !(await d.save())) throw new Error("The last changes could not be saved yet. Please try again."); return docs.step(doc.id, s, note.trim()); }, { then: (r, s) => { d.renew(r); setNote(""); setSure(null); if (s === "finish" || s === "approve") toast.success(`Finished. Its number is ${r.number}`); } });
  const share = useDocsDo((b: { on: boolean; new_link?: boolean }) => docs.share(doc.id, { ...b, phone: phone.trim() }), { then: d.renew });
  const unsign = useDocsDo(() => docs.unsign(doc.id), { done: "Signature taken back", then: d.renew });
  const st = doc.status, slots = slotsOf(doc.data), url = signUrl(doc.share_key), k = KINDS[d.kind];
  const who = d.values[partyKey(d.kind)] || k.party;
  const text = `Dear ${who}, here is the ${k.name.toLowerCase()}${doc.number ? ` ${doc.number}` : ""}${d.company ? ` from ${d.company.name}` : ""}. You can read it${slots.some((s) => s.who !== "company") ? ", sign it" : ""} and download it here: ${url}`;
  const live = ["final", "sent", "signed"].includes(st);
  const stop = st === "draft" && d.missing.length > 0;
  return (
    <div className="space-y-5">
      <Group title={doc.number ?? "Not numbered yet"} aside={<StatusBadge status={st} />}>
        {st === "draft" && (
          <>
            {stop && <Callout tone="warning" title={`${d.missing.length} ${d.missing.length === 1 ? "field is" : "fields are"} still open`} action={<Button size="xs" variant="outline" onClick={() => d.open("fill")}>Fill in</Button>}>{d.missing.slice(0, 4).map(fieldName).join(", ")}{d.missing.length > 4 && "…"}</Callout>}
            {CHECK_WITH[d.kind] && <p className="text-xs text-muted-foreground">{CHECK_WITH[d.kind]}</p>}
            {can && (ask ? <><Textarea aria-label="Note for the administrator" className="min-h-14" placeholder="Note for the administrator (optional)" value={note} onChange={(e) => setNote(e.target.value)} /><Button className="w-full" loading={step.isPending} onClick={() => step.mutate("ask")}><Hourglass /> Ask for approval</Button></> : <Button className="w-full" loading={step.isPending} onClick={() => (stop ? setSure("finish") : step.mutate("finish"))}><CheckCircle2 /> Finish the document</Button>)}
            <p className="text-xs text-muted-foreground">Finishing gives the document its number and locks the text. After that it can be signed and sent.</p>
          </>
        )}
        {st === "review" && (admin ? <><Textarea aria-label="Note" className="min-h-14" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} /><div className="grid grid-cols-2 gap-2"><Button variant="outline" loading={step.isPending} onClick={() => step.mutate("back")}><Undo2 /> Send back</Button><Button loading={step.isPending} onClick={() => step.mutate("approve")}><Check /> Approve</Button></div></> : <><p className="text-sm text-muted-foreground">An administrator has to approve it.</p>{doc.mine && <Button variant="outline" className="w-full" loading={step.isPending} onClick={() => step.mutate("back")}><Undo2 /> Take it back to change it</Button>}</>)}
        {st === "declined" && <Callout tone="danger" title="The other side asks for a change">{doc.events.find((e) => e.what === "declined")?.note}</Callout>}
        {st === "cancelled" && <p className="text-sm text-muted-foreground">Cancelled. The number stays used.</p>}
        {(live || st === "declined" || st === "cancelled") && <div className="grid grid-cols-2 gap-2"><Button variant="outline" size="sm" onClick={d.print}><Printer /> Print or PDF</Button><Button variant="outline" size="sm" onClick={d.word}><FileText /> Word file</Button></div>}
      </Group>
      {slots.length > 0 && (live || st === "declined") && (
        <Group title="Signatures">
          <ul className="space-y-2">{slots.map((s) => { const g = doc.signs.find((x) => x.slot === s.id); const label = s.label.replace(/\{\{([^}]+)\}\}/g, (_, x) => d.values[x] ?? ""); return (
            <li key={s.id} className="flex items-center gap-2.5 rounded-lg border px-3 py-2 text-[13px]">
              {g ? <CheckCircle2 className="size-4 text-success" /> : <PenLine className="size-4 text-muted-foreground" />}
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{label}</span><span className="block text-xs text-muted-foreground">{g ? `${g.name}, ${formatDateTime(g.at)}${g.how === "link" ? `, with the link${g.code_ok ? " and phone digits" : ""}` : ""}` : s.who === "company" ? "Your side" : "With the link, or on paper"}</span></span>
              {can && !g && s.who === "company" && (st === "final" || st === "sent") && <Button size="xs" onClick={() => setSign(s)}>Sign</Button>}
              {can && g?.how === "office" && !doc.signs.some((x) => x.how === "link") && <Button size="icon-xs" variant="ghost" aria-label="Take the signature back" onClick={() => unsign.mutate(undefined)}><X /></Button>}
            </li>
          ); })}</ul>
        </Group>
      )}
      {live && can && (
        <Group title="Send it" aside={<Switch aria-label="Link is open" checked={doc.share_on} disabled={share.isPending} onCheckedChange={(on) => share.mutate({ on })} />}>
          <Field label="Phone of the other side" htmlFor="sp-ph" hint="Its last 4 digits are asked before signing. Without a phone, whoever has the link can sign."><Input id="sp-ph" type="tel" value={phone} maxLength={20} onChange={(e) => setPhone(e.target.value)} onBlur={() => doc.share_on && phone.trim() !== (doc.share_phone ?? "") && share.mutate({ on: true })} /></Field>
          {doc.share_on ? (
            <>
              <Input readOnly aria-label="Link" value={url} onFocus={(e) => e.target.select()} className="text-xs" />
              <div className="grid grid-cols-2 gap-2">
                <Button size="sm" variant="outline" onClick={() => void copy(url, "Link copied")}><Copy /> Copy</Button>
                <Button size="sm" variant="outline" asChild><a href={`${url}?look=1`} target="_blank" rel="noreferrer"><ExternalLink /> Have a look</a></Button>
                <Button size="sm" className="col-span-2" asChild><a href={whatsapp(phone, text)} target="_blank" rel="noreferrer"><MessageCircle /> Send on WhatsApp</a></Button>
              </div>
              <p className="text-xs text-muted-foreground">{doc.seen_count ? `Opened ${doc.seen_count} ${doc.seen_count === 1 ? "time" : "times"}, last ${formatRelative(doc.seen_at)}.` : "Not opened yet."} <button type="button" className="underline" onClick={() => share.mutate({ on: true, new_link: true })}>Make a new link</button></p>
              {onlyHere(url) && <Callout title="Works only on this computer for now">The other side can open it once the software has its own internet address. Until then send the PDF.</Callout>}
            </>
          ) : <Button className="w-full" loading={share.isPending} onClick={() => share.mutate({ on: true })}><Send /> Make the link</Button>}
          {st === "final" && !doc.share_on && <button type="button" className="text-xs text-muted-foreground hover:underline" onClick={() => step.mutate("sent")}>I sent it another way: mark as sent</button>}
        </Group>
      )}
      {can && (live || st === "declined") && (
        <Group title="Change it">
          <div className="flex flex-wrap gap-2">{!doc.signs.some((x) => x.how === "link") && st !== "signed" && <Button size="sm" variant="outline" onClick={() => setSure("reopen")}><Undo2 /> Open it again</Button>}<Button size="sm" variant="ghost" onClick={() => setSure("cancel")}><Ban /> Cancel the document</Button></div>
        </Group>
      )}
      <Group title="What happened"><ol className="space-y-2.5 text-[13px]">{doc.events.map((e, i) => <li key={i} className="flex gap-2.5"><span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand" /><span>{HAPPENED[e.what] ?? e.what}{e.note && <span className="block text-muted-foreground">“{e.note}”</span>}<span className="block text-xs text-muted-foreground">{e.by_name}, {formatDateTime(e.at)}</span></span></li>)}</ol>{doc.project_id && <Link href={`/projects/${doc.project_id}/documents`} className="text-xs text-muted-foreground hover:underline">All documents of {doc.project_name || "this project"}</Link>}{d.total !== null && <p className="text-xs text-muted-foreground">Total {formatINR(d.total)}</p>}</Group>
      <ConfirmDialog open={sure === "finish"} onOpenChange={() => setSure(null)} title="Finish with open fields?" description={<><CircleAlert className="mr-1 inline size-4" />{d.missing.map(fieldName).join(", ")} will be printed as empty lines to fill in by hand.</>} confirmLabel="Finish anyway" loading={step.isPending} onConfirm={() => step.mutate("finish")} />
      <ConfirmDialog open={sure === "reopen"} onOpenChange={() => setSure(null)} title="Open it again to change it?" description={`It keeps its number and becomes ${doc.number} R${doc.revision + 1}. The link closes and signatures are taken off.`} confirmLabel="Open it" loading={step.isPending} onConfirm={() => step.mutate("reopen")} />
      <ConfirmDialog open={sure === "cancel"} onOpenChange={() => setSure(null)} destructive title={`Cancel ${doc.number}?`} description="It stays in your list as cancelled, and the link closes. This cannot be undone." confirmLabel="Cancel the document" loading={step.isPending} onConfirm={() => step.mutate("cancel")} />
      {sign && <SignDialog slot={sign} start={d.company?.signatory ?? user?.name ?? ""} onClose={() => setSign(null)} />}
    </div>
  );
}
function SignDialog({ slot, start, onClose }: { slot: Slot; start: string; onClose: () => void }) {
  const { doc, renew } = useDesk();
  const [name, setName] = React.useState(start);
  const [image, setImage] = React.useState("");
  const put = useDocsDo(() => docs.sign(doc.id, { slot: slot.id, name: name.trim(), image }), { done: "Signed", then: (r) => { renew(r); onClose(); } });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Sign for your company</DialogTitle><DialogDescription>Your name, the date and a fingerprint of the text are kept with it.</DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); put.mutate(undefined); }}>
          <Field label="Your name" htmlFor="sg-n"><Input id="sg-n" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} /></Field>
          <SignPad name={name} onChange={setImage} />
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={!image || !name.trim()} loading={put.isPending}><PenLine /> Sign</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
