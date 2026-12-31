"use client";
// The way through the office: freeze a set, hand it in, answer, get the permit,
// tell the office about plinth and completion.
import * as React from "react";
import { BadgeCheck, Check, CircleAlert, Download, ExternalLink, FileCheck2, HardHat, Inbox, MessageSquareWarning, Printer, Send, Stamp, Trash2, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { attempt } from "@/components/structure/sheets";
import { toast } from "sonner";
import { usePermitChange } from "@/hooks/permit";
import { errorMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";
import { permit, type NewStep } from "@/lib/permit/api";
import { FORMS, printForms } from "@/lib/permit/forms";
import { printSet, sheetsOf, type Meta } from "@/lib/permit/sheets";
import type { Facts, PermitPage, SetLine, Setup, StepKind } from "@/lib/permit/types";
import { cn } from "@/lib/utils";
import { today } from "@/lib/works/words";
import { many, openChecks, Panel } from "./bits";
import { cadFile, edcrFile, predcrFile } from "./drawings";
import { ACCEPT, FileChip, fits } from "./papers";

const STEP: Record<StepKind, { done: string; act: string; icon: typeof Send; tone?: "good" | "bad" }> = {
  submitted: { done: "Handed in", act: "Record that it was handed in", icon: Send },
  query: { done: "The office asks for changes", act: "The office asks for changes", icon: MessageSquareWarning, tone: "bad" },
  replied: { done: "Answered", act: "Record the answer", icon: Send },
  approved: { done: "Approved", act: "Record the approval", icon: Stamp, tone: "good" },
  rejected: { done: "Refused", act: "It was refused", icon: XCircle, tone: "bad" },
  started: { done: "Start of work reported", act: "Start of work reported", icon: HardHat },
  plinth: { done: "Plinth level reported", act: "Plinth level reported", icon: HardHat },
  completed: { done: "Completion reported", act: "Completion reported", icon: FileCheck2 },
  occupancy: { done: "Occupancy certificate received", act: "Occupancy certificate received", icon: BadgeCheck, tone: "good" },
};

export function Track({ id, f, s, page, meta, flush }: { id: string; f: Facts; s: Setup; page: PermitPage; meta: Meta; flush: () => Promise<void> }) {
  const st = page.state;
  const [adding, setAdding] = React.useState<StepKind | null>(null);
  const [dropping, setDropping] = React.useState(false);
  const drop = usePermitChange<string>(id, (e) => permit.dropStep(id, e), { done: "The entry is removed", then: () => setDropping(false) });
  const has = (k: StepKind) => page.events.some((e) => e.kind === k);
  const latest = page.events[page.events.length - 1];
  const approved = st.revision !== null;
  const next: StepKind[] =
    st.now === "draft" || st.now === "rejected" || st.now === "expired" ? (page.sets.length ? ["submitted", ...(st.now === "expired" ? (["approved"] as const) : [])] : [])
    : st.now === "office" ? ["approved", "query", "rejected"]
    : st.now === "query" ? ["replied", "rejected"]
    : st.now === "done" ? (has("occupancy") ? [] : ["occupancy"])
    : [...(["started", "plinth", "completed"] as const).filter((k) => !has(k)), "occupancy", "submitted"];
  const way: [string, boolean, string][] = [
    ["Drawings", page.sets.length > 0, page.sets.length ? `Set P${page.sets[0].revision}` : "Keep a set first"],
    ["At the office", has("submitted"), st.now === "office" ? `Since ${formatDate(st.since)}` : st.now === "query" ? "Waits for your answer" : has("submitted") ? "Handed in" : f.place.portal || "Portal or counter"],
    ["Permit", approved, approved ? st.number : "Then building may start"],
    ["Plinth", has("plinth"), has("plinth") ? "Reported" : "Tell the office"],
    ["Completion", has("completed") || has("occupancy"), has("occupancy") ? "Certificate received" : has("completed") ? "Reported" : "Then you may move in"],
  ];
  const now = way.findIndex((w) => !w[1]);
  return (
    <div className="space-y-4">
      <ol className="grid overflow-hidden rounded-xl border bg-card sm:grid-cols-5">
        {way.map(([t, done, w], k) => (
          <li key={t} aria-current={k === now ? "step" : undefined} className={cn("flex items-center gap-3 border-b px-4 py-3 last:border-0 sm:border-b-0 sm:border-r", k === now && "bg-primary-soft/40")}>
            <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold", done ? "bg-success-soft text-success-soft-foreground" : k === now ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground")}>{done ? <Check className="size-3.5" aria-label="Done" /> : k + 1}</span>
            <span className="min-w-0"><span className="block text-sm font-semibold">{t}</span><span className="block truncate text-xs text-muted-foreground">{w}</span></span>
          </li>
        ))}
      </ol>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <Sets id={id} f={f} page={page} meta={meta} flush={flush} />
          <Panel title={f.place.portal ? `Where it goes: ${f.place.portal}` : "Where it goes"} text={f.place.office}>
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-[8rem_minmax(0,1fr)]">
              {([["Files", f.place.format_note], ["Signs", f.place.signs], ["Time", f.place.time], ["On paper", "4 copies and one of them laminated, when the office takes paper. 6 copies when the fire service has to see them."]] as const).filter((x) => x[1]).map(([k, v]) => <React.Fragment key={k}><dt className="text-muted-foreground">{k}</dt><dd>{v}</dd></React.Fragment>)}
            </dl>
            {f.place.url && <Button asChild variant="outline" size="sm" className="mt-4"><a href={f.place.url} target="_blank" rel="noopener noreferrer"><ExternalLink /> {f.place.url.includes("archirules") ? "How the portal works" : "Open the portal"}</a></Button>}
            <p className="mt-3 text-xs text-muted-foreground">The app does not send anything to the office. The architect uploads the files with their own login.</p>
          </Panel>
        </div>
        <section className="rounded-xl border bg-card p-4 sm:p-5">
          <h2 className="font-semibold">What happened</h2>
          {!page.events.length ? (
            <div className="py-10 text-center"><Inbox className="mx-auto size-8 text-muted-foreground/60" /><p className="mx-auto mt-3 max-w-xs text-sm text-muted-foreground">{page.sets.length ? "Hand the set in, then record the date and the file number here." : "Keep a drawing set first. Then record here when it is handed in."}</p></div>
          ) : (
            <ol className="mt-4 space-y-5">
              {[...page.events].reverse().map((e, i) => {
                const k = STEP[e.kind];
                const files = page.files.filter((x) => x.event_id === e.id);
                return (
                  <li key={e.id} className="relative flex gap-3">
                    {i < page.events.length - 1 && <span className="absolute left-4 top-9 -bottom-5 w-px bg-border" aria-hidden />}
                    <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", k.tone === "good" ? "bg-success-soft text-success-soft-foreground" : k.tone === "bad" ? "bg-danger-soft text-danger-soft-foreground" : "bg-muted")}><k.icon className="size-4" /></span>
                    <div className="min-w-0 flex-1 pt-1">
                      <p className="text-sm font-medium">{k.done}{e.revision ? <span className="font-normal text-muted-foreground"> with set P{e.revision}</span> : null}</p>
                      <p className="text-[13px] text-muted-foreground">{[formatDate(e.on_date), e.number && `No. ${e.number}`, e.office, e.valid_until && `valid until ${formatDate(e.valid_until)}`].filter(Boolean).join(", ")}</p>
                      {e.text && <p className="mt-1.5 whitespace-pre-wrap rounded-lg bg-muted px-3 py-2 text-[13px]">{e.text}</p>}
                      {files.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{files.map((x) => <FileChip key={x.id} id={id} file={x} />)}</div>}
                      <p className="mt-1 text-xs text-muted-foreground">{e.by_name}</p>
                    </div>
                    {page.may_change && e.id === latest?.id && <Button variant="ghost" size="icon-sm" aria-label="Remove the latest entry" onClick={() => setDropping(true)}><Trash2 /></Button>}
                  </li>
                );
              })}
            </ol>
          )}
          {page.may_change && next.length > 0 && <div className="mt-5 flex flex-wrap gap-2 border-t pt-4">{next.map((k, i) => { const x = STEP[k]; return <Button key={k} size="sm" variant={i ? "outline" : "default"} onClick={() => setAdding(k)}><x.icon /> {k === "submitted" && approved ? "Hand in a changed plan" : x.act}</Button>; })}</div>}
          {approved && (
            <div className="mt-4 space-y-2 border-t pt-4">
              <p className="text-[13px] text-muted-foreground">Letters for the office, filled in:</p>
              <div className="flex flex-wrap gap-2">{FORMS.filter((q) => q.when === "build").map((q) => <Button key={q.id} variant="outline" size="xs" onClick={() => attempt(() => printForms([q.id], f, s, page.events))}><Printer /> {q.title}</Button>)}</div>
            </div>
          )}
        </section>
      </div>
      {adding && <Add id={id} kind={adding} page={page} f={f} onClose={() => setAdding(null)} />}
      <ConfirmDialog open={dropping} onOpenChange={setDropping} title="Remove the latest entry?" description="Its files are deleted too." confirmLabel="Remove it" destructive loading={drop.isPending} onConfirm={() => latest && drop.mutate(latest.id)} />
    </div>
  );
}

// ---------------------------------------------------------------- kept sets

function Sets({ id, f, page, meta, flush }: { id: string; f: Facts; page: PermitPage; meta: Meta; flush: () => Promise<void> }) {
  const [note, setNote] = React.useState("");
  const [sure, setSure] = React.useState(false);
  const keep = usePermitChange<void>(id, async () => { await flush(); return permit.keep(id, note); }, { done: "The drawing set is kept", then: () => { setNote(""); setSure(false); } });
  const open = openChecks(f);
  const against = open.filter((c) => c.status === "fail").length;
  const same = page.sets.length > 0 && !page.changed.length;
  const [busy, setBusy] = React.useState<string | null>(null);
  /** The set exactly as it was kept, not as the project is now. */
  const take = async (l: SetLine, what: "pdf" | "cad" | "portal") => {
    setBusy(`${l.revision}${what}`);
    try {
      const q = await permit.set(id, l.revision);
      const m: Meta = { ...meta, revision: l.revision, date: formatDate(l.at) };
      const all = sheetsOf(q.facts, q.setup);
      attempt(() => {
        if (what === "pdf") printSet(all, all, q.facts, q.setup, m);
        else if (what === "cad") cadFile(q.facts, q.setup, m);
        else if ((q.setup.format ?? q.facts.place.format) === "predcr") predcrFile(q.facts, q.setup, m);
        else edcrFile(q.facts, q.setup, m);
      });
    } catch (e) {
      toast.error("The set could not be read", { description: errorMessage(e) });
    }
    setBusy(null);
  };
  const format = f.place.format;
  return (
    <Panel title="Drawing sets" text="A kept set never changes. It is the one you hand in, whatever happens to the plans later.">
      {page.changed.length > 0 && <p className="mb-3 rounded-lg bg-warning-soft px-3 py-2 text-[13px] text-warning-soft-foreground">Changed since set P{page.sets[0].revision}: {page.changed.join(", ")}.</p>}
      {page.sets.length > 0 && (
        <ul className="mb-4 divide-y rounded-lg border">
          {page.sets.map((l) => (
            <li key={l.revision} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
              <span className="font-display text-lg font-semibold tabular-nums">P{l.revision}</span>
              <div className="min-w-0 flex-1 basis-40">
                <p className="truncate text-sm">{l.note || `Kept by ${l.by_name}`}</p>
                <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">{formatDate(l.at)}{page.state.revision === l.revision && <Badge variant="success">Approved</Badge>}{l.against > 0 && <Badge variant="warning">{many(l.against, "point")} against the rules</Badge>}</p>
              </div>
              <Button size="xs" variant="outline" loading={busy === `${l.revision}pdf`} onClick={() => take(l, "pdf")}>{busy !== `${l.revision}pdf` && <Printer />} PDF</Button>
              <Button size="xs" variant="outline" loading={busy === `${l.revision}cad`} onClick={() => take(l, "cad")}>{busy !== `${l.revision}cad` && <Download />} CAD</Button>
              {format !== "pdf" && <Button size="xs" variant="outline" loading={busy === `${l.revision}portal`} onClick={() => take(l, "portal")}>{busy !== `${l.revision}portal` && <Download />} {format === "edcr" ? "eDCR" : "PreDCR"}</Button>}
            </li>
          ))}
        </ul>
      )}
      {page.may_change && !same && (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); if (f.plot.given && (!against || sure)) keep.mutate(); }}>
          {!f.plot.given && <p className="flex items-start gap-2 text-[13px] text-warning-soft-foreground"><CircleAlert className="mt-0.5 size-4 shrink-0" /> Enter the size of your plot under “Site plan” first.</p>}
          {against > 0 && <label className="flex items-start gap-2.5 text-[13px]"><input type="checkbox" className="mt-0.5 size-4 accent-[var(--primary)]" checked={sure} onChange={(e) => setSure(e.target.checked)} /> {many(against, "point")} {against === 1 ? "is" : "are"} against the rules. Keep the set all the same.</label>}
          <div className="flex gap-2">
            <Input aria-label="Note for this set" placeholder="Note, for example: after the visit of the engineer" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} />
            <Button type="submit" className="shrink-0" loading={keep.isPending} disabled={!f.plot.given || (against > 0 && !sure)}>Keep set P{(page.sets[0]?.revision ?? 0) + 1}</Button>
          </div>
        </form>
      )}
    </Panel>
  );
}

// ---------------------------------------------------------------- one entry

function Add({ id, kind, page, f, onClose }: { id: string; kind: StepKind; page: PermitPage; f: Facts; onClose: () => void }) {
  const last = page.events.findLast((e) => e.kind === "submitted");
  const [b, setB] = React.useState<NewStep>({ kind, on: today(), revision: ["submitted", "approved"].includes(kind) ? ((kind === "approved" ? last?.revision : null) ?? page.sets[0]?.revision ?? null) : null, number: "", office: kind === "submitted" ? f.place.portal : "", text: "", valid_until: "" });
  const [files, setFiles] = React.useState<File[]>([]);
  const pick = React.useRef<HTMLInputElement>(null);
  const put = usePermitChange<void>(id, () => permit.step(id, { ...b, valid_until: b.valid_until || null }, files), { done: STEP[kind].done, then: onClose });
  const set = (by: Partial<NewStep>) => setB((x) => ({ ...x, ...by }));
  const ok = !!b.on && (kind !== "approved" || !!b.number?.trim()) && (kind !== "query" || !!b.text?.trim());
  const years = f.place.validity_years;
  const against = kind === "submitted" ? page.sets.find((x) => x.revision === b.revision)?.against : 0;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{STEP[kind].act}</DialogTitle>
          <DialogDescription>{{ submitted: "The app keeps the date and number. It does not send anything.", approved: "From now on the project shows that building may start.", query: "Write down each point, so that nothing is forgotten in the answer.", replied: "When the drawings changed, keep a new set before you hand it in.", rejected: "Note the reasons. You can hand in a new set later.", started: "The office wants to know before work begins.", plinth: "The office can visit now. Work goes on above the plinth when it has no objection.", completed: "Nobody may move in before the occupancy certificate.", occupancy: "Attach the certificate. Banks and the power company ask for it." }[kind]}</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (ok) put.mutate(); }}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Date" htmlFor="step-on"><Input id="step-on" type="date" max={today()} required value={b.on} onChange={(e) => set({ on: e.target.value })} /></Field>
            {(kind === "submitted" || kind === "approved") && <Field label="Drawing set"><Select aria-label="Drawing set" value={b.revision ? String(b.revision) : null} onChange={(v) => set({ revision: v ? Number(v) : null })} options={page.sets.map((l) => ({ value: String(l.revision), label: `P${l.revision}, ${formatDate(l.at)}` }))} /></Field>}
            {kind !== "query" && kind !== "replied" && <Field label={kind === "approved" ? "Number of the permit" : "File number"} optional={kind !== "approved"} htmlFor="step-no"><Input id="step-no" maxLength={80} value={b.number} onChange={(e) => set({ number: e.target.value })} /></Field>}
            {kind === "approved" && <Field label="Valid until" htmlFor="step-until" hint={years ? `Usually ${years} years in ${f.place.name}. The permit says it.` : "The permit says it. Often 2 to 3 years."}><Input id="step-until" type="date" min={b.on} value={b.valid_until ?? ""} onChange={(e) => set({ valid_until: e.target.value })} /></Field>}
            {kind === "submitted" && <Field label="Office or portal" optional htmlFor="step-office"><Input id="step-office" maxLength={160} value={b.office} onChange={(e) => set({ office: e.target.value })} /></Field>}
          </div>
          {!!against && <p className="rounded-lg bg-warning-soft px-3 py-2 text-[13px] text-warning-soft-foreground">This set has {many(against, "point")} against the rules. Expect a question about {against === 1 ? "it" : "them"}.</p>}
          <Field label={kind === "query" ? "What the office asks for" : kind === "rejected" ? "Reasons" : kind === "approved" ? "Conditions in the permit" : "Remarks"} optional={kind !== "query"} htmlFor="step-text"><Textarea id="step-text" rows={kind === "query" ? 5 : 3} maxLength={4000} value={b.text} onChange={(e) => set({ text: e.target.value })} /></Field>
          <div>
            <input ref={pick} type="file" hidden multiple accept={ACCEPT} onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ""; if (fits(l)) setFiles((x) => [...x, ...l].slice(0, 10)); }} />
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => pick.current?.click()}>{kind === "approved" ? "Attach the permit and stamped drawings" : "Attach a letter or receipt"}</Button>
              {files.map((x, i) => <span key={i} className="inline-flex max-w-52 items-center gap-1 rounded-md border px-2 py-1 text-xs"><span className="truncate">{x.name}</span><button type="button" aria-label={`Leave out ${x.name}`} onClick={() => setFiles(files.filter((_, k) => k !== i))}><XCircle className="size-3.5 text-muted-foreground" /></button></span>)}
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={put.isPending} disabled={!ok}>Record it</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
