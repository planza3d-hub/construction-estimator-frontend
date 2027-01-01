"use client";
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Eye, FileText, FileUp, LayoutTemplate, MoreHorizontal, Paperclip, PenLine, RotateCcw, Search, Sparkles, Stamp, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { may, useAuth } from "@/lib/auth";
import { formatINR, formatRelative } from "@/lib/format";
import { cn } from "@/lib/utils";
import { docs } from "@/lib/documents/api";
import { useAi, useCompany, useDocs, useDocsDo, useOwnTemplates } from "@/lib/documents/hooks";
import { GROUPS, KINDS, kindKeys, type Group } from "@/lib/documents/kinds";
import { newPage } from "@/lib/documents/looks";
import { fromOwn, fromReady, make, readFile, type Start } from "@/lib/documents/make";
import { source } from "@/lib/documents/project";
import { READY } from "@/lib/documents/templates";
import type { FileIn } from "@/lib/documents/api";
import type { DocRow, Kind } from "@/lib/documents/types";
import { toHtml } from "@/lib/documents/html";
import { PageContainer } from "@/components/layout/page";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { LetterheadDialog } from "./letterhead-dialog";
import { KindPick, ProjectPick, StatusBadge, pickFile, upload } from "./pick";
import { StartDialog } from "./start-dialog";
import { Mini, sample } from "./static";
import { Writing, type Job } from "./writing";

const IDEAS: { short: string; text: string; kind: Kind }[] = [
  { short: "Order for cement and steel", text: "Purchase order for 200 bags of PPC cement at 410 per bag and 5 tonnes of 12 mm Fe 550 steel at 62,000 per tonne. Delivery to the site by next Friday, payment 30 days after delivery.", kind: "purchase_order" },
  { short: "Agreement for a new home", text: "Construction agreement with the home owner for a ground plus one house, 2400 sq ft, at 2,150 per sq ft, 10 months, 1 year defect period, payment in 8 stages.", kind: "agreement" },
  { short: "Notice for late payment", text: "Polite but firm letter to the customer: the payment for the roof slab stage, 4,50,000, is 20 days late. Ask for payment within 7 days, otherwise the work slows down.", kind: "notice" },
  { short: "Tile work ka work order", text: "Tiling ka kaam contractor ko dena hai: 1800 sq ft vitrified flooring, 38 rupaye per sq ft, sirf labour. 25 din mein khatam, 10% advance, 5% retention.", kind: "work_order" },
];
/** The kind that the words speak of most. */
export function guess(text: string): Kind | null {
  const t = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ")} `;
  let best: Kind | null = null, most = 0;
  for (const k of kindKeys) {
    if (k === "other") continue;
    const name = KINDS[k].name.toLowerCase();
    let n = t.includes(` ${name} `) || t.includes(` ${k.replace(/_/g, " ")} `) ? 10 : 0;
    for (const w of KINDS[k].words.split(" ")) if (t.includes(` ${w} `)) n += w.length <= 3 ? 3 : 2;
    if (n > most) { most = n; best = k; }
  }
  return best;
}

/** `of`: only the papers of this project, on its own page. */
export function DocumentsHome({ of }: { of?: string } = {}) {
  const { user } = useAuth();
  const can = may(user, "documents"), cost = may(user, "see_cost");
  const query = useSearchParams();
  const project = of ?? query.get("project"), all = query.get("view") === "templates";
  const router = useRouter();
  const company = useCompany();
  const c = company.data ?? null;
  const [start, setStart] = React.useState<Start | null>(null);
  const [job, setJob] = React.useState<Job | null>(null);
  const [head, setHead] = React.useState(false);
  const kinds = kindKeys.filter((k) => cost || !KINDS[k].money);
  const ready = React.useMemo(() => READY.filter((r) => cost || !KINDS[r.kind].money).map((r) => fromReady(r, c)), [c, cost]);
  const own = useOwnTemplates().data;
  const go = (view: string | null) => { const p = new URLSearchParams(); if (project && !of) p.set("project", project); if (view) p.set("view", view); router.push(`${of ? `/projects/${of}` : ""}/documents${p.size ? `?${p}` : ""}`); };
  if (company.isError) return <PageContainer><Card><ErrorState error={company.error} onRetry={() => void company.refetch()} /></Card></PageContainer>;
  return (
    <>
      {can && !all && <Ask key={project ?? ""} project={project} kinds={kinds} company={c} loaded={company.isSuccess} onWrite={setJob} ready={ready} onHead={() => setHead(true)} />}
      <PageContainer className="space-y-10">
        {can && <Templates ready={ready} own={(own ?? []).map(fromOwn)} loaded={company.isSuccess} company={c} all={all} onAll={(v) => go(v ? "templates" : null)} onPick={setStart} onHead={() => setHead(true)} />}
        {!all && <Shelf project={project} can={can} />}
      </PageContainer>
      {start && <StartDialog start={start} company={c} project={project} onClose={() => setStart(null)} onWrite={(j) => { setStart(null); setJob(j); }} />}
      {job && <Writing job={job} onClose={() => setJob(null)} />}
      {head && <LetterheadDialog onClose={() => setHead(false)} />}
    </>
  );
}

// ---------------------------------------------------------------- the wish

function Ask({ project: first, kinds, company, loaded, ready, onWrite, onHead }: { project: string | null; kinds: Kind[]; company: import("@/lib/documents/types").Company | null; loaded: boolean; ready: Start[]; onWrite: (j: Job) => void; onHead: () => void }) {
  const ai = useAi();
  const router = useRouter();
  const [text, setText] = React.useState("");
  const [picked, setPicked] = React.useState<Kind | null>(null);
  const [project, setProject] = React.useState(first);
  const [files, setFiles] = React.useState<FileIn[]>([]);
  const [word, setWord] = React.useState<{ name: string; html: string; title: string; content: import("@tiptap/core").JSONContent; left: string[] } | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [over, setOver] = React.useState(false);
  const found = guess(text), kind = picked ?? (found && kinds.includes(found) ? found : "letter");
  const take = async (list: File[]) => {
    setBusy(true);
    try {
      for (const f of list) {
        if (/\.docx$/i.test(f.name)) {
          const { readWord } = await import("@/lib/documents/docx-read");
          const r = await readWord(f, (b, n) => upload(b, n));
          setWord({ name: f.name, html: toHtml(r.content), title: r.title || f.name.replace(/\.docx$/i, ""), content: r.content, left: r.left });
        } else { const got = await readFile(f); setFiles((o) => [...o, got].slice(0, 6)); }
      }
    } catch (e) { toast.error(errorMessage(e)); } finally { setBusy(false); }
  };
  const send = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    try {
      const s = await source(project), page = newPage(company, company?.look ? undefined : READY.find((r) => r.kind === kind)?.look);
      if (word && !text.trim() && !files.length) {
        // a Word file alone is opened as it is
        const { id } = await docs.create(make({ kind: picked ?? guess(word.title) ?? "other", title: word.title.slice(0, 200), content: word.content, page: { ...page, look: "plain", head: { ...page.head } }, company, source: s }));
        if (word.left.length) toast.info(`Not taken over from Word: ${word.left.join(", ")}.`, { duration: 9000 });
        router.push(`/documents/${id}`);
        return;
      }
      const model = ready.find((r) => r.kind === kind);
      onWrite({ kind, wish: text.trim() || (files.length ? "Make this document from the attached files. Take over every fact, line and amount exactly." : ""), page, company, source: s, files, model: word?.html || (model ? toHtml(model.data.content) : "") });
    } catch (x) { toast.error(errorMessage(x)); } finally { setBusy(false); }
  };
  const fan = ["agreement", "quotation", "purchase_order"].map((k) => ready.find((r) => r.id === k)).filter((x) => !!x);
  return (
    <section className="relative overflow-hidden bg-[#14181c] text-white" onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); void take([...e.dataTransfer.files]); }}>
      <div aria-hidden className="absolute inset-0 opacity-[0.07] [background-image:linear-gradient(#fff_1px,transparent_1px),linear-gradient(90deg,#fff_1px,transparent_1px)] [background-size:32px_32px]" />
      <div className="relative mx-auto grid max-w-[1400px] items-center gap-10 px-4 py-9 sm:px-6 lg:grid-cols-[minmax(0,1fr)_25rem] lg:px-8 xl:grid-cols-[minmax(0,1fr)_31rem]">
        <div className="min-w-0">
          <h1 className="text-balance text-3xl font-extrabold tracking-[-0.035em] sm:text-4xl">What do you need in writing?</h1>
          <p className="mt-2 max-w-xl text-sm text-white/70">Say it in your own words, in any language. You get a finished document on your letterhead and change what you like.</p>
          <form onSubmit={send} className={cn("mt-5 rounded-2xl bg-white p-3 text-[#14181c] shadow-2xl transition", over && "ring-4 ring-brand")}>
            <label htmlFor="docs-wish" className="sr-only">What the document is for</label>
            <textarea id="docs-wish" rows={3} maxLength={8000} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); if (ai && text.trim()) void send(); } }} placeholder={ai === false ? "The assistant needs a Claude API key. Templates below work without it." : "Purchase order to Sri Balaji Steels for 5 tonnes of 12 mm steel at 62,000 per tonne…"} className="block w-full resize-none bg-transparent px-1.5 text-[15px] leading-relaxed outline-none placeholder:text-zinc-400" />
            {(files.length > 0 || word) && (
              <ul className="flex flex-wrap gap-1.5 px-1 pb-2">
                {word && <Chip name={word.name} onRemove={() => setWord(null)} />}
                {files.map((f, i) => <Chip key={i} name={f.name} onRemove={() => setFiles(files.filter((_, k) => k !== i))} />)}
              </ul>
            )}
            <div className="light-form flex flex-wrap items-center gap-2">
              <KindPick kinds={kinds} value={kind} onChange={setPicked} className="h-9 w-40 border-zinc-300 bg-white text-[13px] text-[#14181c]" />
              <div className="w-40 [&_button]:border-zinc-300 [&_button]:bg-white [&_button]:text-[#14181c]"><ProjectPick value={project} onChange={setProject} /></div>
              <button type="button" onClick={() => pickFile(".docx,application/pdf,image/*", true, (f) => void take(f))} disabled={busy} className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-zinc-700 hover:bg-zinc-100" title="Word, PDF or photo"><Paperclip className="size-4" /> Add a file</button>
              <Button type="submit" className="ml-auto" loading={busy} disabled={!loaded || !(word || (ai && (text.trim() || files.length)))}>{word && !text.trim() && !files.length ? <><FileUp /> Open it</> : <><Sparkles /> Write it</>}</Button>
            </div>
          </form>
          {ai !== false && <div className="mt-3 flex flex-wrap gap-2">{IDEAS.filter((i) => kinds.includes(i.kind)).map((i) => <button key={i.short} type="button" onClick={() => { setText(i.text); setPicked(i.kind); document.getElementById("docs-wish")?.focus(); }} className="rounded-full border border-white/20 px-3 py-1 text-xs text-white/85 transition hover:border-brand hover:text-brand">{i.short}</button>)}</div>}
        </div>
        <button type="button" onClick={onHead} aria-label="Change your letterhead" className="group relative mx-auto hidden h-80 w-full text-left lg:block">
          {fan.map((s, i) => (
            <span key={s.id} className="absolute top-1/2 w-[46%] transition duration-500 ease-out" style={{ left: `${i * 27}%`, transform: `translateY(-50%) rotate(${(i - 1) * 5}deg) translateY(${Math.abs(i - 1) * 10}px)`, zIndex: i === 1 ? 2 : 1 }}>
              <Mini title={s.name} data={{ ...s.data, fields: sample(s.data, company) }} company={company} blank className="rounded-sm shadow-[0_18px_50px_-10px_rgb(0_0_0/0.7)]" />
            </span>
          ))}
          <span className="absolute bottom-0 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-brand px-3 py-1.5 text-xs font-semibold text-brand-foreground shadow-lg transition group-hover:scale-105"><Stamp className="mr-1.5 inline size-3.5" />{company ? "Change your letterhead" : "Add your letterhead"}</span>
        </button>
      </div>
    </section>
  );
}
const Chip = ({ name, onRemove }: { name: string; onRemove: () => void }) => <li className="flex items-center gap-1.5 rounded-md bg-zinc-100 py-1 pl-2 pr-1 text-xs"><FileText className="size-3.5" /><span className="max-w-48 truncate">{name}</span><button type="button" aria-label={`Remove ${name}`} onClick={onRemove} className="rounded p-0.5 hover:bg-zinc-200"><X className="size-3" /></button></li>;

// ---------------------------------------------------------------- templates

const FIRST = ["blank", "quotation", "boq", "purchase_order", "agreement", "invoice", "work_order", "proposal"];
function Templates({ ready, own, loaded, company, all, onAll, onPick, onHead }: { ready: Start[]; own: Start[]; loaded: boolean; company: import("@/lib/documents/types").Company | null; all: boolean; onAll: (v: boolean) => void; onPick: (s: Start) => void; onHead: () => void }) {
  const [find, setFind] = React.useState("");
  const [drop, setDrop] = React.useState<Start | null>(null);
  const del = useDocsDo(docs.deleteTemplate, { done: "Template removed", then: () => setDrop(null) });
  const { user } = useAuth();
  const fits = (s: Start) => !find.trim() || `${s.name} ${s.about} ${KINDS[s.kind].name} ${KINDS[s.kind].words}`.toLowerCase().includes(find.trim().toLowerCase());
  const card = (s: Start) => (
    <li key={s.id} className="group relative">
      <button type="button" onClick={() => onPick(s)} className="block w-full text-left focus-visible:outline-none">
        <span className="block rounded-xl bg-[#e9e8e3] p-3 transition duration-300 group-hover:bg-brand/70 group-focus-within:ring-2 group-focus-within:ring-ring dark:bg-white/8">
          <Mini title={s.name} data={{ ...s.data, fields: { ...sample(s.data, company), ...(s.own ? {} : s.data.fields) } }} company={company} blank className="rounded-[3px] shadow-md transition duration-300 group-hover:-translate-y-1 group-hover:shadow-xl" />
        </span>
        <span className="mt-2 block text-[13px] font-semibold">{s.name}</span>
        {all && <span className="block text-xs text-muted-foreground">{s.about || KINDS[s.kind].name}</span>}
      </button>
      {s.own && (s.own.mine || user?.role === "admin") && <Button size="icon-xs" variant="secondary" aria-label={`Remove the template ${s.name}`} className="absolute right-1.5 top-1.5 opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100" onClick={() => setDrop(s)}><Trash2 /></Button>}
    </li>
  );
  if (!loaded) return <div className="grid grid-cols-2 gap-5 sm:grid-cols-4 xl:grid-cols-8">{FIRST.map((k) => <Skeleton key={k} className="aspect-[210/297] rounded-xl" />)}</div>;
  const grid = "grid grid-cols-2 gap-x-5 gap-y-7 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6";
  return (
    <section aria-labelledby="tpl">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h2 id="tpl" className={cn("mr-auto font-semibold tracking-tight", all ? "text-2xl" : "text-lg")}>{all ? "Templates" : "Start from a template"}</h2>
        {all && <div className="relative w-full sm:w-72"><Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input aria-label="Search templates" className="pl-9" placeholder="Search, e.g. PO, RA bill, minutes" value={find} onChange={(e) => setFind(e.target.value)} /></div>}
        <Button size="sm" variant="outline" onClick={onHead}><Stamp /> Letterhead</Button>
        <Button size="sm" variant="outline" onClick={() => onAll(!all)}>{all ? "Back to documents" : <><LayoutTemplate /> All {ready.length + own.length} templates</>}</Button>
      </div>
      {!all ? (
        <ul className="grid grid-cols-2 gap-5 sm:grid-cols-4 xl:grid-cols-8">{[...own.slice(0, 2), ...FIRST.map((k) => ready.find((r) => r.id === k)).filter((x): x is Start => !!x)].slice(0, 8).map(card)}</ul>
      ) : (
        <div className="space-y-9">
          {own.some(fits) && <div><h3 className="mb-3 text-sm font-semibold text-muted-foreground">Your own</h3><ul className={grid}>{own.filter(fits).map(card)}</ul></div>}
          {GROUPS.map((g) => { const list = ready.filter((r) => KINDS[r.kind].group === g && fits(r)); return list.length ? <div key={g}><h3 className="mb-3 text-sm font-semibold text-muted-foreground">{g}</h3><ul className={grid}>{list.map(card)}</ul></div> : null; })}
          {!ready.some(fits) && !own.some(fits) && <EmptyState compact icon={<Search />} title="No template with these words" description="Describe the document on the page before and the assistant writes it." action={<Button onClick={() => onAll(false)}>Describe it</Button>} />}
        </div>
      )}
      <ConfirmDialog open={!!drop} onOpenChange={(o) => !o && setDrop(null)} title={`Remove the template “${drop?.name}”?`} description="Documents made from it stay as they are." confirmLabel="Remove" destructive loading={del.isPending} onConfirm={() => del.mutate(drop!.id)} />
    </section>
  );
}

// ---------------------------------------------------------------- the papers

type Filter = "all" | "review" | "draft" | "out" | "signed" | "bin";
function Shelf({ project, can }: { project: string | null; can: boolean }) {
  const [filter, setFilter] = React.useState<Filter>("all");
  const [group, setGroup] = React.useState<Group | null>(null);
  const [find, setFind] = React.useState("");
  const [many, setMany] = React.useState(24);
  const list = useDocs({ project: project ?? undefined });
  const bin = useDocs({ project: project ?? undefined, bin: true }, filter === "bin");
  const [drop, setDrop] = React.useState<DocRow | null>(null);
  const remove = useDocsDo(docs.remove, { done: "Moved to the bin", then: () => setDrop(null) });
  const erase = useDocsDo(docs.remove, { done: "Deleted for good", then: () => setDrop(null) });
  const back = useDocsDo(docs.restore, { done: "Back on the shelf" });
  const copy = useCopy();
  const q = filter === "bin" ? bin : list;
  const rows = list.data ?? [];
  const is: Record<Filter, (d: DocRow) => boolean> = { all: () => true, review: (d) => d.status === "review", draft: (d) => d.status === "draft", out: (d) => d.status === "sent" || d.status === "declined", signed: (d) => d.status === "signed", bin: () => true };
  const words = find.trim().toLowerCase();
  const shown = (q.data ?? []).filter((d) => is[filter](d) && (!group || KINDS[d.kind].group === group) && (!words || `${d.title} ${d.number ?? ""} ${d.party} ${d.project_name} ${KINDS[d.kind].name} ${KINDS[d.kind].words}`.toLowerCase().includes(words)));
  const chips: [Filter, string][] = [["all", "All"], ["draft", "Being written"], ["review", "Waiting for approval"], ["out", "With the other side"], ["signed", "Signed"]];
  return (
    <section aria-labelledby="shelf">
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <h2 id="shelf" className="mr-auto font-display text-xl font-bold tracking-tight">{project ? "Documents of this project" : "Your documents"}{project && <Link href="/documents" className="ml-3 text-xs font-medium text-muted-foreground hover:underline">Show all projects</Link>}</h2>
        {rows.length > 0 && <div className="relative w-full sm:w-72"><Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input aria-label="Search documents" className="pl-9" placeholder="Name, number, customer…" value={find} onChange={(e) => setFind(e.target.value)} /></div>}
      </div>
      {(rows.length > 0 || filter === "bin") && (
        <div className="mb-5 flex flex-wrap items-center gap-2">
          {chips.map(([k, n]) => { const count = rows.filter(is[k]).length; return (k === "all" || count > 0) && <button key={k} type="button" aria-pressed={filter === k} onClick={() => setFilter(k)} className={cn("flex items-baseline gap-2 rounded-full border px-3.5 py-1.5 text-[13px] font-medium transition", filter === k ? "border-foreground bg-foreground text-background" : "bg-card hover:border-foreground/40")}>{n}<span className={cn("tabular text-xs", filter === k ? "opacity-70" : "text-muted-foreground")}>{count}</span></button>; })}
          <select aria-label="Group" value={group ?? ""} onChange={(e) => setGroup((e.target.value || null) as Group | null)} className="h-8 rounded-full border bg-card px-3 text-[13px] font-medium"><option value="">Every kind</option>{GROUPS.map((g) => <option key={g}>{g}</option>)}</select>
          <button type="button" aria-pressed={filter === "bin"} onClick={() => setFilter(filter === "bin" ? "all" : "bin")} className={cn("ml-auto flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] text-muted-foreground hover:text-foreground", filter === "bin" && "bg-muted text-foreground")}><Trash2 className="size-3.5" /> Bin</button>
        </div>
      )}
      {q.isError ? <Card><ErrorState error={q.error} onRetry={() => void q.refetch()} /></Card> : q.isPending ? <div className="grid grid-cols-2 gap-5 md:grid-cols-3 xl:grid-cols-5">{[1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="aspect-[3/4] rounded-xl" />)}</div> : !shown.length ? (
        <Card className="rounded-2xl"><EmptyState compact icon={<FileText />} title={filter === "bin" ? "The bin is empty" : rows.length ? "Nothing fits this choice" : "No document yet"} description={rows.length ? undefined : can ? "Describe one above or start from a template. It is saved here by itself." : "Documents your team makes are shown here."} /></Card>
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {shown.slice(0, many).map((d) => (
              <li key={d.id} className="group relative flex flex-col overflow-hidden rounded-xl border bg-card transition duration-300 hover:shadow-xl">
                <Link href={`/documents/${d.id}`} className="flex flex-1 flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                  <span className="block bg-[#e9e8e3] px-5 pt-5 dark:bg-white/8"><span className="block max-h-44 overflow-hidden rounded-t-[3px] shadow-md"><Mini title={d.title} data={d.preview} className="transition duration-300 group-hover:-translate-y-1" /></span></span>
                  <span className="flex flex-1 flex-col gap-1 border-t p-3.5">
                    <span className="truncate text-sm font-semibold" title={d.title}>{d.title}</span>
                    <span className="truncate text-xs text-muted-foreground">{[KINDS[d.kind].name, d.number && `${d.number}${d.revision ? ` R${d.revision}` : ""}`].filter(Boolean).join(" · ")}</span>
                    <span className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-1.5"><StatusBadge status={d.status} />{d.amount !== null && <span className="tabular ml-auto text-[13px] font-semibold">{formatINR(d.amount)}</span>}</span>
                    <span className="flex items-center gap-1.5 truncate text-[11px] text-muted-foreground">{d.seen_count > 0 && <span className="inline-flex items-center gap-1"><Eye className="size-3" />{d.seen_count}×</span>}<span className="truncate">{d.updated_by}, {formatRelative(d.updated_at)}</span></span>
                  </span>
                </Link>
                {can && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild><Button size="icon-xs" variant="secondary" aria-label={`More for ${d.title}`} className="absolute right-2 top-2 shadow-sm"><MoreHorizontal /></Button></DropdownMenuTrigger>
                    <DropdownMenuContent align="end">
                      {filter === "bin" ? <><DropdownMenuItem onSelect={() => back.mutate(d.id)}><RotateCcw /> Take out of the bin</DropdownMenuItem>{!d.number && <DropdownMenuItem onSelect={() => setDrop(d)}><Trash2 /> Delete for good</DropdownMenuItem>}</> : (
                        <><DropdownMenuItem asChild><Link href={`/documents/${d.id}`}><PenLine /> Open</Link></DropdownMenuItem><DropdownMenuItem onSelect={() => copy.mutate(d.id)}><FileText /> Make a copy</DropdownMenuItem><DropdownMenuItem onSelect={() => setDrop(d)}><Trash2 /> Move to the bin</DropdownMenuItem></>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </li>
            ))}
          </ul>
          {shown.length > many && <div className="mt-6 text-center"><Button variant="outline" onClick={() => setMany(many + 48)}>Show more <ArrowRight /></Button></div>}
        </>
      )}
      <ConfirmDialog open={!!drop} onOpenChange={(o) => !o && setDrop(null)} title={filter === "bin" ? `Delete “${drop?.title}” for good?` : `Move “${drop?.title}” to the bin?`} description={filter === "bin" ? "This cannot be undone." : "Its link stops working. You can take it out of the bin again."} confirmLabel={filter === "bin" ? "Delete for good" : "Move to the bin"} destructive loading={remove.isPending || erase.isPending} onConfirm={() => (filter === "bin" ? erase : remove).mutate(drop!.id)} />
    </section>
  );
}

/** A copy starts as a draft without number, links and signatures. */
export function useCopy() {
  const router = useRouter();
  return useDocsDo(async (id: string) => {
    const d = await docs.read(id);
    const fields = { ...d.data.fields };
    delete fields["doc.number"];
    return docs.create({ kind: d.kind, title: `${d.title} (copy)`.slice(0, 200), project_id: d.project_id, project_name: d.project_name, party: d.party, amount: d.amount === null ? null : Number(d.amount), due_on: d.due_on, data: { ...d.data, fields, remarks: [] } });
  }, { done: "Copy made", then: ({ id }) => router.push(`/documents/${id}`) });
}
