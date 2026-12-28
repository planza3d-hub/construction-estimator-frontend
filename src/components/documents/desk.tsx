"use client";
// The writing desk: one paper, its tools and everything around it.
import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import type { Editor, JSONContent } from "@tiptap/core";
import { useEditorState } from "@tiptap/react";
import { ArrowLeft, Check, ChevronDown, CloudOff, Copy, FileDown, FileText, Loader2, Lock, Minus, PanelRightClose, Plus, Printer, Send, Sparkles, Stamp, TextCursorInput, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { ApiError, errorMessage } from "@/lib/api";
import { may, useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { docs } from "@/lib/documents/api";
import { ITSELF, onPaper, partyKey } from "@/lib/documents/fields";
import { useAi, useCompany, useDoc, useDocsDo, useOwnTemplates, useSource, docKey } from "@/lib/documents/hooks";
import { KINDS } from "@/lib/documents/kinds";
import { paper } from "@/lib/documents/looks";
import { fromOwn, printed } from "@/lib/documents/make";
import { factsOf, type Source } from "@/lib/documents/project";
import type { Company, Doc, DocData, DocDraft, Page, Slot } from "@/lib/documents/types";
import type { Party } from "@/lib/works/types";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ErrorState } from "@/components/ui/states";
import { AiPanel, MarkedMenu } from "./assistant";
import { DeskContext, tableAt, useDesk, type Desk as DeskT, type Note, type PagePart, type Panel } from "./desk-context";
import { address } from "./files";
import { useCopy } from "./home";
import { LetterheadDialog } from "./letterhead-dialog";
import { fillShares, find, hits, replaceHit, step as stepHit, type Live } from "./live";
import { GAP, MM } from "./paging";
import { ClausesPanel, FillPanel, OutlinePanel, PagePanel, RemarksPanel, SendPanel, VersionsPanel } from "./panels";
import { Pick, StatusBadge } from "./pick";
import { Ribbon, TABS, useInserts, type Tab } from "./ribbon";
import { Paper, printPaper } from "./sheets";
import { askKey } from "./writing";

export function DocumentPage() {
  const { id } = useParams<{ id: string }>();
  const doc = useDoc(id), company = useCompany(), source = useSource(doc.data?.project_id ?? null);
  const error = doc.error ?? company.error;
  if (error && !doc.data) return <div className="m-auto w-full max-w-md p-6"><ErrorState error={error} onRetry={() => { void doc.refetch(); void company.refetch(); }} /><p className="text-center"><Button variant="outline" asChild><Link href="/documents"><ArrowLeft /> All documents</Link></Button></p></div>;
  // a project that is gone must not stop the paper
  if (!doc.data || !company.isSuccess || source.isPending) return <div className="flex flex-1 items-center justify-center bg-[#e9e8e3] dark:bg-[#0c0f10]" aria-busy><Loader2 className="size-6 animate-spin text-muted-foreground" /></div>;
  return <Desk key={id} first={doc.data} company={company.data ?? null} firstSource={source.data ?? NONE} />;
}
const NONE: Source = { project: null, estimate: null, site: null, money: null, extra: [], names: {} };
type Saving = "saved" | "dirty" | "saving" | "failed" | "conflict";
const PANELS: Record<Panel, string> = { fill: "Fill in", ai: "Assistant", page: "Page design", outline: "Outline", clauses: "Clause library", remarks: "Remarks", versions: "Versions", send: "Finish and send" };

function Desk({ first, company, firstSource }: { first: Doc; company: Company | null; firstSource: Source }) {
  const { user } = useAuth();
  const can = may(user, "documents");
  const q = useQueryClient();
  const router = useRouter();
  const [doc, setDoc] = React.useState(first);
  const [round, setRound] = React.useState(0);
  const edit = can && doc.status === "draft" && !doc.deleted_at;
  const [title, setTitle] = React.useState(doc.title);
  const [kind, setKind] = React.useState(doc.kind);
  const [stored, setPageState] = React.useState<Page>(doc.data.page);
  const [saved, setSaved] = React.useState(doc.data.fields);
  const [own, setOwn] = React.useState<string[]>(doc.data.own ?? []);
  const [remarks, setRemarksState] = React.useState(doc.data.remarks ?? []);
  const [project, setProjectState] = React.useState<string | null>(doc.project_id);
  const [content, setContent] = React.useState<JSONContent>(doc.data.content);
  const [total, setTotal] = React.useState<number | null>(doc.amount === null ? null : Number(doc.amount));
  const other = useSource(project);
  const source = project === doc.project_id && !other.data ? firstSource : (other.data ?? NONE);
  const [made, setMade] = React.useState<{ editor: Editor; live: Live } | null>(null);
  const [panel, setPanel] = React.useState<Panel | null>(null);
  const [part, setPart] = React.useState<PagePart>("head");
  const [field, setFieldAt] = React.useState<string | null>(null);
  const [talk, setTalk] = React.useState<Note[]>([]);
  const [cue, setCue] = React.useState<DeskT["cue"]>(null);
  const [tab, setTab] = React.useState<Tab>("home");
  const [finding, setFinding] = React.useState(false);
  const [dialog, setDialog] = React.useState<"head" | "template" | "bin" | null>(null);
  const [signsAt, setSignsAt] = React.useState<number | null>(null);
  const [state, setState] = React.useState<Saving>("saved");
  const [by, setBy] = React.useState("");
  const [pages, setPages] = React.useState(1);
  const stage = React.useRef<HTMLDivElement>(null);
  const ai = useAi();
  const copy = useCopy();

  // the letterhead of today as long as it is written, the one it had after that
  const page = React.useMemo<Page>(() => (edit ? { ...stored, company: printed(company) } : stored), [edit, stored, company]);
  const facts = React.useMemo(() => factsOf(source, company, kind), [source, company, kind]);
  const values = React.useMemo<Record<string, string>>(() => {
    const nr = doc.number ? `${doc.number}${doc.revision ? ` R${doc.revision}` : ""}` : "Draft";
    if (!edit) return { ...saved, "doc.title": title, "doc.number": saved["doc.number"] ?? nr };
    return { ...saved, ...facts, ...Object.fromEntries(own.filter((k) => saved[k] !== undefined).map((k) => [k, saved[k]])), "doc.title": title, "doc.number": nr };
  }, [saved, facts, own, title, doc.number, doc.revision, edit]);
  const keys = React.useMemo(() => onPaper({ content, page }), [content, page]);
  const missing = React.useMemo(() => keys.filter((k) => !ITSELF.has(k) && !values[k]), [keys, values]);

  // ------------------------------------------------------------ saving
  const draft = (): DocDraft => {
    const editor = made?.editor, now = editor && !editor.isDestroyed ? editor.getJSON() : content;
    const on = onPaper({ content: now, page });
    const keep = new Set([...on, ...own]);
    keep.delete("doc.title");
    return {
      kind, title: title.trim() || KINDS[kind].name, project_id: project, project_name: source.project?.name ?? (project === doc.project_id ? doc.project_name : ""), party: values[partyKey(kind)] ?? "",
      amount: total, due_on: KINDS[kind].due && /^\d{4}-\d{2}-\d{2}$/.test(values["doc.due"] ?? "") ? values["doc.due"] : null,
      data: { content: now, page, fields: Object.fromEntries([...keep].filter((k) => values[k] && !(k === "doc.number" && !doc.number)).map((k) => [k, values[k]])), own, remarks },
    };
  };
  const latest = React.useRef({ draft, edit });
  React.useEffect(() => { latest.current = { draft, edit }; });
  const rev = React.useRef(doc.rev), dirty = React.useRef(false), busy = React.useRef<Promise<void> | null>(null), timer = React.useRef<ReturnType<typeof setTimeout>>(undefined), alive = React.useRef(true), again = React.useRef(() => {});
  const save = React.useCallback(async (): Promise<boolean> => {
    clearTimeout(timer.current);
    while (busy.current) await busy.current;
    if (!dirty.current || !latest.current.edit) return true;
    dirty.current = false;
    let ok = true;
    const show = (s: Saving) => alive.current && setState(s);
    show("saving");
    busy.current = docs.save(first.id, { ...latest.current.draft(), rev: rev.current }).then((r) => { rev.current = r.rev; if (!dirty.current) show("saved"); }, (e): void => {
      ok = false;
      if (e instanceof ApiError && e.code === "changed") { setBy(String((e.details as { by?: string } | null)?.by ?? "Someone")); show("conflict"); return; }
      dirty.current = true;
      show("failed");
      if (e instanceof ApiError && e.status >= 400 && e.status < 500 && e.status !== 408 && e.status !== 429) { dirty.current = false; toast.error(errorMessage(e)); } else timer.current = setTimeout(() => again.current(), 6000);
    }).finally(() => { busy.current = null; });
    await busy.current;
    return ok;
  }, [first.id]);
  const touch = React.useCallback(() => { if (!latest.current.edit) return; dirty.current = true; setState((s) => (s === "conflict" ? s : "dirty")); clearTimeout(timer.current); timer.current = setTimeout(() => void save(), 1300); }, [save]);
  React.useEffect(() => {
    alive.current = true;
    again.current = () => void save();
    const leave = (e: BeforeUnloadEvent) => { if (dirty.current || busy.current) e.preventDefault(); };
    const hide = () => { if (document.visibilityState === "hidden") void save(); };
    window.addEventListener("beforeunload", leave);
    document.addEventListener("visibilitychange", hide);
    return () => { alive.current = false; window.removeEventListener("beforeunload", leave); document.removeEventListener("visibilitychange", hide); void save().then(() => q.invalidateQueries({ queryKey: ["docs", "list"] })); };
  }, [save, q]);

  const take = (d: Doc) => {
    rev.current = d.rev; dirty.current = false;
    setDoc(d); setTitle(d.title); setKind(d.kind); setPageState(d.data.page); setSaved(d.data.fields); setOwn(d.data.own ?? []); setRemarksState(d.data.remarks ?? []); setProjectState(d.project_id); setContent(d.data.content); setTotal(d.amount === null ? null : Number(d.amount));
    setState("saved"); setMade(null); setRound((n) => n + 1);
    q.setQueryData(docKey(d.id), d);
  };
  const theirs = async () => { try { take(await docs.read(first.id)); } catch (e) { toast.error(errorMessage(e)); } };
  const mine = async () => { try { const d = await docs.read(first.id); await docs.keep(first.id, `Of ${d.updated_by}, before it was replaced`); rev.current = d.rev; dirty.current = true; setState("dirty"); await save(); } catch (e) { toast.error(errorMessage(e)); } };

  // ------------------------------------------------------------ what the tools do
  const open: DeskT["open"] = React.useCallback((p, more) => { setPanel(p); if (more?.part) setPart(more.part); setFieldAt(more?.field ?? null); }, []);
  const setPage = (p: Partial<Page>) => { setPageState((o) => ({ ...o, ...p })); touch(); };
  const setField = (k: string, v: string) => {
    setSaved((o) => { if ((o[k] ?? "") === v) return o; const n = { ...o }; if (v) n[k] = v; else delete n[k]; return n; });
    setOwn((o) => (v ? (o.includes(k) ? o : [...o, k]) : o.filter((x) => x !== k)));
    touch();
  };
  const write = React.useRef(setField);
  React.useEffect(() => { write.current = setField; });
  const setParty = (p: Party) => { const f = Object.entries({ name: p.name, phone: p.phone, gstin: p.gstin, pan: p.pan, trade: p.trade }).filter(([, v]) => v).map(([k, v]) => [`party.${k}`, String(v)]); setSaved((o) => ({ ...o, ...Object.fromEntries(f) })); setOwn((o) => [...new Set([...o, ...f.map(([k]) => k)])]); touch(); };
  const print = async () => {
    await save();
    const e = stage.current?.querySelector<HTMLElement>(".stage");
    if (!e) return;
    const p = await printPaper(e, page, [doc.number, title].filter(Boolean).join(" "));
    p.print();
  };
  const word = async () => {
    try {
      await save();
      const { writeWord, saveFile } = await import("@/lib/documents/docx-write");
      const live = made!.live;
      saveFile(await writeWord({ data: { content: made!.editor.getJSON(), page, fields: values }, title, value: live.value, signs: doc.signs, address: (s) => address(s, live.path) }), `${[doc.number, title].filter(Boolean).join(" ")}.docx`);
    } catch (e) { toast.error(errorMessage(e)); }
  };

  const ready = React.useCallback((editor: Editor, live: Live) => {
    live.onField = (key) => { setPanel("fill"); setFieldAt(null); requestAnimationFrame(() => setFieldAt(key)); };
    live.onSigns = (pos) => setSignsAt(pos);
    live.onValue = (key, v) => write.current(key, v);
    live.onNote = (what, all, table, row) => {
      if (what === "rates") toast.info("The prices above now add up to this total.", { id: "sums", description: "Every price was changed in the same proportion.", action: { label: "Undo", onClick: () => { editor.chain().focus().undo().run(); } } });
      else if (all !== null) toast.warning(`The stages add up to ${Math.round(all * 100) / 100} %, not 100 %.`, { id: "sums", description: all < 100 ? "A part of the price is not in any stage yet." : "Together they ask for more than the price.", action: { label: "Adjust others", onClick: () => fillShares(editor, table, row) } });
    };
    setMade({ editor, live });
  }, []);
  // the list of fields and headings need not follow every letter
  const slow = React.useRef<ReturnType<typeof setTimeout>>(undefined);
  const changed = (e: Editor) => { touch(); clearTimeout(slow.current); slow.current = setTimeout(() => { if (!e.isDestroyed) setContent(e.getJSON()); }, 500); };
  React.useEffect(() => () => clearTimeout(slow.current), []);

  // questions the assistant had when it wrote the paper
  React.useEffect(() => {
    const raw = sessionStorage.getItem(askKey(first.id));
    if (!raw) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    try { const list = JSON.parse(raw) as string[]; setTalk([{ who: "ai", text: `The document is written. ${list.length === 1 ? "One thing is open:" : "A few things are open:"}\n${list.map((x) => `• ${x}`).join("\n")}\nAnswer here, or fill in the yellow fields.` }]); setPanel("ai"); } catch { /* nothing to show */ }
    const t = setTimeout(() => sessionStorage.removeItem(askKey(first.id)), 1500);
    return () => clearTimeout(t);
  }, [first.id]);
  // on a wide screen the fields to fill in are open from the start
  const began = React.useRef(false);
  React.useEffect(() => { if (began.current) return; began.current = true; if (window.innerWidth >= 1180 && !sessionStorage.getItem(askKey(first.id))) requestAnimationFrame(() => setPanel(edit ? "fill" : "send")); }, [edit, first.id]);

  const keyed = React.useRef({ print, save });
  React.useEffect(() => { keyed.current = { print, save }; });
  React.useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") setFinding(false);
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const c = e.key.toLowerCase();
      if (c === "s") { e.preventDefault(); void keyed.current.save(); }
      if (c === "p") { e.preventDefault(); void keyed.current.print(); }
      if (c === "f") { e.preventDefault(); setFinding(true); }
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, []);
  React.useEffect(() => { document.title = title || "Document"; }, [title]);

  const desk: DeskT = {
    doc, can, edit, kind, title, page, values, own, remarks, total, company, source, editor: made?.editor ?? null, live: made?.live ?? null, keys, missing, panel, part, field, talk, setTalk, open, cue,
    setKind: (k) => { setKind(k); touch(); }, setPage, setField, setProject: (p) => { setProjectState(p); touch(); }, setParty, setRemarks: (r) => { setRemarksState(r); touch(); }, save, renew: take, print: () => void print(), word: () => void word(),
    letterhead: () => setDialog("head"), template: () => setDialog("template"), tell: (what) => setCue((o) => ({ what, n: (o?.n ?? 0) + 1 })),
  };
  const bring = (d: DocData) => { if (!made) return; made.editor.commands.setContent(d.content); setPageState(d.page); setSaved(d.fields); setOwn(d.own ?? []); touch(); toast.success("The older state is back. Undo brings the newer text again."); };
  const inTable = useEditorState({ editor: made?.editor ?? null, selector: ({ editor: e }) => (e ? !!tableAt(e) : false) });
  const bin = useDocsDo(docs.remove, { done: "Moved to the bin", then: () => { dirty.current = false; router.push("/documents"); } });
  const live = ["final", "sent", "signed"].includes(doc.status);

  return (
    <DeskContext.Provider value={desk}>
      <div className="flex h-[calc(100dvh-3.5rem)] min-w-0 flex-col lg:h-dvh">
        {/* the name and what happens with it */}
        <div className="flex items-center gap-2 border-b bg-card px-2 py-2 sm:px-3">
          <Button variant="ghost" size="icon-sm" asChild><Link href={doc.project_id ? `/projects/${doc.project_id}/documents` : "/documents"} aria-label="All documents"><ArrowLeft /></Link></Button>
          <div className="min-w-0 flex-1">
            <input aria-label="Name of the document" value={title} maxLength={200} readOnly={!edit} onChange={(e) => { setTitle(e.target.value); touch(); }} className="block w-full max-w-xl truncate rounded-md bg-transparent px-1.5 text-[15px] font-semibold outline-none hover:bg-accent focus:bg-accent read-only:hover:bg-transparent" />
            <p className="flex items-center gap-2 px-1.5 text-xs text-muted-foreground"><span className="truncate">{[KINDS[kind].name, doc.number && `${doc.number}${doc.revision ? ` R${doc.revision}` : ""}`].filter(Boolean).join(" · ")}</span>{edit ? <SaveState state={state} /> : <span className="flex items-center gap-1"><Lock className="size-3" /> {can ? "Locked" : "To read"}</span>}</p>
          </div>
          <span className="hidden md:block"><StatusBadge status={doc.status} /></span>
          {edit && ai !== false && <Button size="sm" variant="outline" aria-label="Assistant" className="max-sm:px-2.5" onClick={() => setPanel(panel === "ai" ? null : "ai")}><Sparkles className="text-[#a87a00] dark:text-brand" /> <span className="max-sm:hidden">Assistant</span></Button>}
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button size="sm" variant="outline" aria-label="Get it" className="max-sm:px-2"><FileDown /> <span className="max-sm:hidden">Get it</span> <ChevronDown className="!size-3" /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuItem onSelect={() => void print()}><Printer /> Print, or save as PDF</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => void word()}><FileText /> Word file (.docx)</DropdownMenuItem>
              {can && <><DropdownMenuSeparator /><DropdownMenuItem onSelect={() => void save().then(() => copy.mutate(doc.id))}><Copy /> Make a copy</DropdownMenuItem><DropdownMenuItem onSelect={() => setDialog("template")}><Stamp /> Save as template</DropdownMenuItem><DropdownMenuItem onSelect={() => setDialog("bin")}><Trash2 /> Move to the bin</DropdownMenuItem></>}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button size="sm" className="max-sm:px-2.5" onClick={() => setPanel(panel === "send" ? null : "send")}>{doc.status === "draft" ? <Check /> : <Send />} {doc.status === "draft" ? "Finish" : live && !doc.share_on ? "Sign and send" : "Status"}</Button>
        </div>

        {state === "conflict" && <div role="alert" className="flex flex-wrap items-center gap-2 border-b bg-warning-soft px-4 py-2 text-sm text-warning-soft-foreground"><span className="flex-1">{by} changed this document while you had it open. Which one should stay?</span><Button size="xs" variant="outline" onClick={() => void theirs()}>Load the one of {by}</Button><Button size="xs" onClick={() => void mine()}>Keep mine</Button></div>}
        {!!doc.deleted_at && <div className="border-b bg-danger-soft px-4 py-2 text-sm text-danger-soft-foreground">This document is in the bin. Take it out under Documents → Bin to change it.</div>}

        {edit && (
          <>
            <div role="tablist" aria-label="Tools" className="flex shrink-0 items-center gap-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] border-b bg-card px-3">
              {TABS.map(([k, n]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onMouseDown={(e) => e.preventDefault()} onClick={() => setTab(k)} className={cn("-mb-px border-b-2 border-transparent px-3 py-1.5 text-[13px] font-medium text-muted-foreground transition hover:text-foreground max-sm:px-2 aria-selected:border-brand aria-selected:text-foreground", k === "table" && inTable && tab !== "table" && "text-[#8a6500] dark:text-brand")}>{n}</button>)}
              <button type="button" onClick={() => setPanel(panel === "fill" ? null : "fill")} className={cn("ml-auto flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium", missing.length ? "bg-primary-soft text-primary-soft-foreground" : "text-muted-foreground hover:bg-accent")}><TextCursorInput className="size-3.5" /> {missing.length ? `${missing.length} open` : "Fields"}</button>
            </div>
            <Ribbon tab={tab} onFind={() => setFinding(true)} />
          </>
        )}

        <div className="relative flex min-h-0 flex-1">
          <Stage box={stage} page={page} pages={pages}>
            {(zoom) => (
              <Paper key={round} start={content} page={page} title={title} fields={values} signs={doc.signs} edit={edit} zoom={zoom} label={title} onReady={ready} onChange={changed} onLaid={(l) => setPages(l.pages)} onSum={(t) => { setTotal((o) => { if (o !== t && edit) queueMicrotask(touch); return t; }); }} onPart={(p) => open("page", { part: p })} />
            )}
          </Stage>
          {finding && made && <FindBar editor={made.editor} edit={edit} onClose={() => setFinding(false)} />}
          {made && edit && <><MarkedMenu key={`m${round}`} editor={made.editor} /><SlashMenu key={`s${round}`} editor={made.editor} /></>}
          {panel && (
            <aside aria-label={PANELS[panel]} className="absolute inset-0 z-40 flex flex-col border-l bg-card sm:left-auto sm:w-[22rem] lg:static lg:z-auto lg:w-[21rem] xl:w-[23rem]">
              <div className="flex items-center justify-between border-b px-4 py-2"><h2 className="text-sm font-semibold">{PANELS[panel]}</h2><Button size="icon-xs" variant="ghost" aria-label="Close the panel" onClick={() => setPanel(null)}><PanelRightClose /></Button></div>
              <div className="min-h-0 flex-1 overflow-y-auto p-4">
                {panel === "fill" ? <FillPanel key={round} /> : panel === "ai" ? <AiPanel /> : panel === "page" ? <PagePanel /> : panel === "outline" ? <OutlinePanel /> : panel === "clauses" ? <ClausesPanel /> : panel === "remarks" ? <RemarksPanel /> : panel === "versions" ? <VersionsPanel onBring={bring} /> : <SendPanel key={`${doc.status}${doc.share_on}`} />}
              </div>
            </aside>
          )}
        </div>
      </div>
      {dialog === "head" && <LetterheadDialog onClose={() => setDialog(null)} />}
      {dialog === "template" && <TemplateDialog data={() => draft().data} kind={kind} start={title} onClose={() => setDialog(null)} />}
      {signsAt !== null && made && <SlotsDialog editor={made.editor} pos={signsAt} onClose={() => setSignsAt(null)} />}
      <ConfirmDialog open={dialog === "bin"} onOpenChange={() => setDialog(null)} destructive title={`Move “${title}” to the bin?`} description="Its link stops working. You can take it out of the bin again." confirmLabel="Move to the bin" loading={bin.isPending} onConfirm={() => void save().then(() => bin.mutate(doc.id))} />
    </DeskContext.Provider>
  );
}

function SaveState({ state }: { state: Saving }) {
  return <span role="status" className="flex shrink-0 items-center gap-1">{state === "saved" ? <><Check className="size-3" /> Saved</> : state === "failed" ? <span className="flex items-center gap-1 text-danger"><CloudOff className="size-3" /> Not saved, trying again</span> : state === "conflict" ? <span className="text-danger">Not saved</span> : <><Loader2 className="size-3 animate-spin" /> Saving</>}</span>;
}

// ---------------------------------------------------------------- the table the paper lies on

function Words({ editor }: { editor: Editor }) {
  const count = useEditorState({ editor, selector: ({ editor: e }) => e.state.doc.textBetween(0, e.state.doc.content.size, " ").match(/\S+/g)?.length ?? 0 });
  return <span className="tabular max-sm:hidden">{count.toLocaleString("en-IN")} words</span>;
}

function Stage({ box, page, pages, children }: { box: React.RefObject<HTMLDivElement | null>; page: Page; pages: number; children: (zoom: number) => React.ReactNode }) {
  const { w, h } = paper(page);
  const [room, setRoom] = React.useState(0);
  const [own, setOwn] = React.useState<number | null>(null);
  const [at, setAt] = React.useState(1);
  React.useLayoutEffect(() => { const e = box.current!; const look = () => setRoom(e.clientWidth); const o = new ResizeObserver(look); o.observe(e); look(); return () => o.disconnect(); }, [box]);
  const fit = Math.max(0.25, Math.min(1.25, (room - (room > 700 ? 64 : 16)) / (w * MM)));
  const zoom = own ?? fit;
  const set = (z: number) => setOwn(Math.min(2.5, Math.max(0.25, Math.round(z * 20) / 20)));
  React.useEffect(() => {
    const e = box.current!;
    const wheel = (x: WheelEvent) => { if (!x.ctrlKey) return; x.preventDefault(); setOwn((o) => Math.min(2.5, Math.max(0.25, (o ?? fit) * (x.deltaY < 0 ? 1.08 : 0.93)))); };
    e.addEventListener("wheel", wheel, { passive: false });
    return () => e.removeEventListener("wheel", wheel);
  }, [box, fit]);
  const pitch = (h * MM + GAP) * zoom;
  const { editor } = useDesk();
  return (
    <div className="relative flex min-w-0 flex-1 flex-col">
      <div ref={box} className="min-h-0 flex-1 overflow-auto bg-[#e9e8e3] dark:bg-[#0c0f10]" onScroll={(e) => setAt(Math.min(pages, Math.max(1, Math.floor((e.currentTarget.scrollTop + e.currentTarget.clientHeight * 0.4) / pitch) + 1)))}>
        <div className="mx-auto w-fit py-8 pb-24 max-sm:py-3">{room > 0 && children(zoom)}</div>
      </div>
      <div className="flex items-center gap-3 border-t bg-card px-3 py-1 text-xs text-muted-foreground">
        <span className="tabular">Page {Math.min(at, pages)} of {pages}</span>{editor && <Words editor={editor} />}
        <span className="ml-auto flex items-center gap-1"><Button size="icon-xs" variant="ghost" aria-label="Smaller" onClick={() => set(zoom - 0.1)}><Minus /></Button><button type="button" title="Fit the page to the window" onClick={() => setOwn(null)} className="tabular w-11 rounded hover:text-foreground">{Math.round(zoom * 100)}%</button><Button size="icon-xs" variant="ghost" aria-label="Larger" onClick={() => set(zoom + 0.1)}><Plus /></Button></span>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- find

function FindBar({ editor, edit, onClose }: { editor: Editor; edit: boolean; onClose: () => void }) {
  const [t, setT] = React.useState("");
  const [by, setBy] = React.useState("");
  const [exact, setExact] = React.useState(false);
  const f = useEditorState({ editor, selector: ({ editor: e }) => { const h = hits(e); return { n: h.hits.length, now: h.now }; } });
  const go = (v: string, x: boolean) => { if (find(editor, v, x)) stepHit(editor, 0); };
  React.useEffect(() => () => { if (!editor.isDestroyed) find(editor, "", false); }, [editor]);
  return (
    <div role="search" className="absolute right-4 top-3 z-30 w-80 space-y-2 rounded-xl border bg-popover p-3 shadow-xl lg:right-auto lg:left-1/2 lg:-translate-x-1/2" onKeyDown={(e) => { if (e.key === "Escape") onClose(); }}>
      <div className="flex items-center gap-1"><Input autoFocus aria-label="Find" placeholder="Find" className="h-8" value={t} onChange={(e) => { setT(e.target.value); go(e.target.value, exact); }} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); stepHit(editor, e.shiftKey ? -1 : 1); } }} /><span className="tabular w-14 shrink-0 text-center text-xs text-muted-foreground">{t ? (f.n ? `${f.now + 1} of ${f.n}` : "none") : ""}</span><Button size="icon-xs" variant="ghost" aria-label="Close" onClick={onClose}><X /></Button></div>
      {edit && <div className="flex items-center gap-1"><Input aria-label="Replace with" placeholder="Replace with" className="h-8" value={by} onChange={(e) => setBy(e.target.value)} /><Button size="xs" variant="outline" disabled={!f.n} onClick={() => { replaceHit(editor, by, false); go(t, exact); }}>One</Button><Button size="xs" variant="outline" disabled={!f.n} onClick={() => { const n = f.n; replaceHit(editor, by, true); find(editor, t, exact); toast.success(`${n} replaced`); }}>All</Button></div>}
      <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={exact} onChange={(e) => { setExact(e.target.checked); go(t, e.target.checked); }} /> Capital and small letters must match</label>
    </div>
  );
}

// ---------------------------------------------------------------- "/" in an empty line

function SlashMenu({ editor }: { editor: Editor }) {
  const all = useInserts();
  const [shut, setShut] = React.useState("");
  const [at, setAt] = React.useState(0);
  const typed = useEditorState({ editor, selector: ({ editor: e }) => { const { $from, empty } = e.state.selection; if (!empty || $from.parent.type.name !== "paragraph" || $from.depth !== 1) return null; const m = $from.parent.textContent.match(/^\/([\p{L}\d ]{0,24})$/u); return m ? { q: m[1].toLowerCase(), pos: $from.start() } : null; } });
  const list = typed ? all.filter((x) => `${x.name} ${x.words}`.toLowerCase().includes(typed.q)) : [];
  const on = !!typed && list.length > 0 && shut !== `${typed.pos}`;
  const now = Math.min(at, list.length - 1);
  const run = (i: number) => { const x = list[i]; const { $from } = editor.state.selection; editor.chain().focus().deleteRange({ from: $from.start(), to: $from.end() }).run(); setAt(0); x.run(editor); };
  const act = React.useRef<(k: KeyboardEvent) => void>(() => {});
  React.useEffect(() => { act.current = (k) => { if (!on) return; if (k.key === "ArrowDown") setAt((now + 1) % list.length); else if (k.key === "ArrowUp") setAt((now - 1 + list.length) % list.length); else if (k.key === "Enter" || k.key === "Tab") run(now); else if (k.key === "Escape") setShut(`${typed.pos}`); else return; k.preventDefault(); k.stopPropagation(); }; });
  React.useEffect(() => { const d = editor.view.dom, f = (k: KeyboardEvent) => act.current(k); d.addEventListener("keydown", f, true); return () => d.removeEventListener("keydown", f, true); }, [editor]);
  if (!on) return null;
  const c = editor.view.coordsAtPos(typed.pos), low = c.bottom + 330 > window.innerHeight;
  return (
    <ul role="listbox" aria-label="Insert" className="fixed z-50 max-h-80 w-72 overflow-y-auto rounded-xl border bg-popover p-1.5 shadow-xl" style={{ left: Math.min(c.left, window.innerWidth - 300), ...(low ? { bottom: window.innerHeight - c.top + 6 } : { top: c.bottom + 6 }) }}>
      {list.map((x, i) => <li key={x.id} role="option" aria-selected={i === now} ref={i === now ? (e) => e?.scrollIntoView({ block: "nearest" }) : undefined}><button type="button" onMouseDown={(e) => e.preventDefault()} onMouseEnter={() => setAt(i)} onClick={() => run(i)} className={cn("flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-[13px]", i === now && "bg-accent")}><x.icon className="size-4 text-muted-foreground" />{x.name}</button></li>)}
    </ul>
  );
}

// ---------------------------------------------------------------- dialogs

function SlotsDialog({ editor, pos, onClose }: { editor: Editor; pos: number; onClose: () => void }) {
  const [slots, setSlots] = React.useState<Slot[]>(() => (editor.state.doc.nodeAt(pos)?.attrs.slots as Slot[]) ?? []);
  const set = (i: number, s: Partial<Slot>) => setSlots(slots.map((x, k) => (k === i ? { ...x, ...s } : x)));
  const put = () => { const n = editor.state.doc.nodeAt(pos); if (n?.type.name === "signs") editor.view.dispatch(slots.length ? editor.state.tr.setNodeMarkup(pos, null, { slots }) : editor.state.tr.delete(pos, pos + n.nodeSize)); onClose(); };
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Places to sign</DialogTitle><DialogDescription>Your side signs here in the software, the other side with the link or on paper.</DialogDescription></DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); put(); }}>
          {slots.map((s, i) => <div key={s.id} className="flex items-center gap-2"><Pick aria-label="Who signs" className="w-36" value={s.who} onChange={(e) => set(i, { who: e.target.value as Slot["who"] })}><option value="company">Your side</option><option value="client">Other side</option><option value="witness">Witness</option></Pick><Input aria-label="Words above the line" maxLength={120} value={s.label} onChange={(e) => set(i, { label: e.target.value })} /><Button type="button" size="icon-sm" variant="ghost" aria-label="Remove" onClick={() => setSlots(slots.filter((_, k) => k !== i))}><Trash2 /></Button></div>)}
          {slots.length < 8 && <Button type="button" size="sm" variant="outline" onClick={() => setSlots([...slots, { id: `s${Math.max(0, ...slots.map((s) => Number(s.id.slice(1)) || 0)) + 1}`, who: "client", label: "Customer" }])}><Plus /> Another place</Button>}
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={slots.some((s) => !s.label.trim())}>{slots.length ? "Done" : "Remove it"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function TemplateDialog({ data, kind, start, onClose }: { data: () => DocData; kind: Doc["kind"]; start: string; onClose: () => void }) {
  const own = (useOwnTemplates().data ?? []).filter((t) => t.mine).map(fromOwn);
  const [name, setName] = React.useState(start);
  const [about, setAbout] = React.useState("");
  const same = own.find((t) => t.name.trim().toLowerCase() === name.trim().toLowerCase());
  const save = useDocsDo(async () => {
    const d = data(), { company: _c, ...page } = d.page;
    void _c;
    // the names and dates of this one paper stay out
    const b = { kind, name: name.trim(), about: about.trim() || same?.about || "", data: { content: d.content, page, fields: {}, own: [], remarks: [] } };
    if (same) await docs.changeTemplate(same.id, b); else await docs.addTemplate(b);
  }, { done: "Template saved. It stands first under Documents", then: onClose });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Save as template</DialogTitle><DialogDescription>Text, look and tables are kept. What stands in the fields stays out, so the next document asks for it.</DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(undefined); }}>
          <Field label="Name" htmlFor="td-n" warning={same ? "You have a template with this name. It will be replaced." : null}><Input id="td-n" autoFocus maxLength={120} value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="What it is for" htmlFor="td-a" optional><Input id="td-a" maxLength={300} value={about} onChange={(e) => setAbout(e.target.value)} /></Field>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" loading={save.isPending} disabled={!name.trim()}>{same ? "Replace it" : "Save"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
