"use client";
// Forms to print and the documents that go in with them.
import * as React from "react";
import { Check, Circle, FileDown, Paperclip, Printer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { attempt } from "@/components/structure/sheets";
import { usePermitChange } from "@/hooks/permit";
import { errorMessage, request } from "@/lib/api";
import { permit } from "@/lib/permit/api";
import { FORMS, printForms } from "@/lib/permit/forms";
import { PAPER_GROUPS, papersOf, type PaperInfo } from "@/lib/permit/papers";
import type { Facts, FileLine, PermitPage, Setup } from "@/lib/permit/types";
import { cn } from "@/lib/utils";
import { Panel } from "./bits";

export const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.dwg,.dxf";
const MB = 25;

export async function openFile(id: string, file: FileLine) {
  try {
    const url = URL.createObjectURL(await request<Blob>(permit.filePath(id, file.id), { blob: true }));
    const a = document.createElement("a");
    a.href = url;
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  } catch (e) {
    toast.error("The file could not be opened", { description: errorMessage(e) });
  }
}
/** Too large files are named before anything is sent. */
export const fits = (l: File[]) => {
  const big = l.find((f) => f.size > MB * 1024 * 1024);
  if (big) toast.error(`“${big.name}” is larger than ${MB} MB`);
  return !big;
};

export function FileChip({ id, file, onDrop }: { id: string; file: FileLine; onDrop?: () => void }) {
  return (
    <span className="inline-flex max-w-full items-center rounded-md border bg-background text-xs">
      <button className="inline-flex min-w-0 items-center gap-1.5 rounded-md px-2 py-1 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => openFile(id, file)}><FileDown className="size-3.5 shrink-0" /><span className="truncate">{file.name}</span></button>
      {onDrop && <button aria-label={`Remove ${file.name}`} className="rounded-md px-1.5 py-1 text-muted-foreground hover:text-danger focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={onDrop}><Trash2 className="size-3.5" /></button>}
    </span>
  );
}

export function Papers({ id, f, s, page }: { id: string; f: Facts; s: Setup; page: PermitPage }) {
  const list = papersOf(f, s);
  const state = (p: PaperInfo) => page.papers.find((x) => x.paper === p.key)?.state ?? "todo";
  const must = list.filter((p) => p.need === "always" && state(p) !== "not_needed");
  const ready = must.filter((p) => state(p) === "ready").length;
  const wide = list.find((p) => p.key === "road_widening")?.need === "always";
  const apply = FORMS.filter((q) => q.when === "apply" && (q.id !== "b" || wide));
  const print = (ids: string[]) => attempt(() => printForms(ids, f, s, page.events));
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <section className="overflow-hidden rounded-xl border bg-card">
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
          <div><h2 className="font-semibold">Documents</h2><p className="mt-0.5 text-[13px] text-muted-foreground">Tick what is in hand and attach a scan, so that all of it is in one place on the day you apply.</p></div>
          <span className="text-sm font-semibold tabular-nums">{ready} of {must.length} ready</span>
        </div>
        <div className="h-1 bg-muted" aria-hidden><div className="h-full bg-success transition-[width]" style={{ width: `${must.length ? (ready / must.length) * 100 : 0}%` }} /></div>
        {(Object.keys(PAPER_GROUPS) as (keyof typeof PAPER_GROUPS)[]).map((g) => (
          <div key={g} className="border-t">
            <h3 className="px-4 pb-1 pt-4 text-xs font-medium text-muted-foreground sm:px-5">{PAPER_GROUPS[g]}</h3>
            <ul className="divide-y">{list.filter((p) => p.group === g).map((p) => <Line key={p.key} id={id} p={p} page={page} onForm={p.form ? () => print([p.form!]) : undefined} />)}</ul>
          </div>
        ))}
      </section>
      <Panel title="Forms, filled in" text="From the Model Building Bye-Laws 2016. Many offices use these; a portal with its own online form asks for the same figures." aside={undefined} className="xl:sticky xl:top-4">
        <ul className="-mx-1 divide-y">
          {apply.map((q) => (
            <li key={q.id} className="flex items-start gap-3 px-1 py-3">
              <span className="mt-0.5 w-9 shrink-0 text-sm font-semibold tabular-nums">{q.no}</span>
              <div className="min-w-0 flex-1"><p className="text-sm font-medium">{q.title}</p><p className="text-xs text-muted-foreground">{q.text}</p><p className="mt-0.5 text-xs text-muted-foreground">Signs: {q.by}{q.stamp && ". On stamp paper"}</p></div>
              <Button variant="outline" size="icon-sm" aria-label={`Print form ${q.no}`} onClick={() => print([q.id])}><Printer /></Button>
            </li>
          ))}
        </ul>
        <Button className="mt-3 w-full" onClick={() => print(apply.map((q) => q.id))}><Printer /> Print all forms</Button>
        <p className="mt-3 text-xs text-muted-foreground">Dotted lines are left where the app has no answer. Fill them in under “Details” or by hand.</p>
      </Panel>
    </div>
  );
}

function Line({ id, p, page, onForm }: { id: string; p: PaperInfo; page: PermitPage; onForm?: () => void }) {
  const kept = page.papers.find((x) => x.paper === p.key);
  const files = page.files.filter((x) => x.paper === p.key);
  const state = kept?.state ?? "todo";
  const pick = React.useRef<HTMLInputElement>(null);
  const put = usePermitChange<{ state: string; files?: File[] }>(id, (b) => permit.paper(id, p.key, { state: b.state, note: kept?.note ?? "" }, b.files ?? []));
  const drop = usePermitChange<string>(id, (file) => permit.dropFile(id, file), { done: "The file is removed" });
  const quiet = state === "not_needed" || (p.need !== "always" && state === "todo");
  return (
    <li className={cn("flex items-start gap-3 px-4 py-3 sm:px-5", quiet && "text-muted-foreground")}>
      {page.may_change ? <Checkbox className="mt-0.5" aria-label={`${p.title} is ready`} checked={state === "ready"} disabled={put.isPending} onCheckedChange={(v) => put.mutate({ state: v === true ? "ready" : "todo" })} /> : state === "ready" ? <Check className="mt-0.5 size-4 text-success" aria-label="Ready" /> : <Circle className="mt-0.5 size-4 text-muted-foreground" aria-label="Open" />}
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">{p.title}{state === "not_needed" ? <Badge variant="neutral">Not needed</Badge> : p.need === "if" ? <Badge variant="neutral">If asked for</Badge> : null}</p>
        <p className="text-[13px] text-muted-foreground">{p.why}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">{p.from}</p>
        {files.length > 0 && <div className="mt-2 flex flex-wrap gap-1.5">{files.map((x) => <FileChip key={x.id} id={id} file={x} onDrop={page.may_change ? () => drop.mutate(x.id) : undefined} />)}</div>}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center">
        {onForm && <Button variant="ghost" size="icon-sm" aria-label={`Print the form for ${p.title}`} onClick={onForm}><Printer /></Button>}
        {page.may_change && (
          <>
            <input ref={pick} type="file" hidden multiple accept={ACCEPT} onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ""; if (l.length && fits(l)) put.mutate({ state: "ready", files: l }); }} />
            <Button variant="ghost" size="xs" loading={put.isPending} onClick={() => pick.current?.click()}>{!put.isPending && <Paperclip />} Attach</Button>
            {p.need !== "always" || state === "not_needed" ? null : <Button variant="ghost" size="xs" disabled={put.isPending || state === "ready"} onClick={() => put.mutate({ state: "not_needed" })}>Not needed</Button>}
          </>
        )}
      </div>
    </li>
  );
}
