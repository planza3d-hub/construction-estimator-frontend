"use client";
// Between the gallery and the paper: for whom, for which project, by hand or
// by the assistant.
import * as React from "react";
import { useRouter } from "next/navigation";
import { FileText, Sparkles } from "lucide-react";
import { docs } from "@/lib/documents/api";
import { partyKey } from "@/lib/documents/fields";
import { useAi, useDocsDo, useSource } from "@/lib/documents/hooks";
import { CHECK_WITH, KINDS } from "@/lib/documents/kinds";
import { fromProject, hasExamples, make, modelOf, noExamples, type Start } from "@/lib/documents/make";
import { factsOf } from "@/lib/documents/project";
import type { Company } from "@/lib/documents/types";
import { useParties } from "@/lib/works/hooks";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/combobox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { ProjectPick } from "./pick";
import { Mini, sample } from "./static";
import type { Job } from "./writing";

export function StartDialog({ start, company, project: first, onClose, onWrite }: { start: Start; company: Company | null; project: string | null; onClose: () => void; onWrite: (j: Job) => void }) {
  const router = useRouter();
  const ai = useAi();
  const kind = KINDS[start.kind], other = partyKey(start.kind) === "party.name";
  const [project, setProject] = React.useState(first);
  const [name, setName] = React.useState<string | null>(null);
  const [title, setTitle] = React.useState("");
  const [wish, setWish] = React.useState("");
  const [take, setTake] = React.useState(true);
  const source = useSource(project);
  const parties = useParties().data ?? [];
  const facts = source.data ? factsOf(source.data, company, start.kind) : {};
  const who = name ?? (other ? "" : (facts["client.name"] ?? ""));
  const party = other ? parties.find((p) => p.name === who) ?? null : null;
  const table = source.data ? fromProject(start.kind, source.data) : null;
  // made-up quantities must not end up in the paper of a real project
  const samples = !start.own && !(table && take) && hasExamples(start.data.content);
  const [wants, setWants] = React.useState<boolean | null>(null);
  const keep = wants ?? !project;
  const usual = [start.id === "blank" ? "Document" : start.name, who || source.data?.project?.name].filter(Boolean).join(", ");
  const base = { kind: start.kind, page: start.data.page, company, source: source.data!, party, partyName: who.trim() || undefined, fields: start.own ? Object.fromEntries(Object.entries(start.data.fields).filter(([k]) => start.data.own?.includes(k) && !who)) : undefined };
  const create = useDocsDo(() => docs.create(make({ ...base, title: (title.trim() || usual).slice(0, 200), content: samples && !keep ? noExamples(start.data.content) : start.data.content, table: take ? table?.html : undefined })), { then: ({ id }) => router.push(`/documents/${id}`) });
  const preview = React.useMemo(() => ({ ...start.data, fields: { ...sample(start.data, company), ...start.data.fields } }), [start, company]);
  const ready = !!source.data && !source.isFetching;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto">
        <div className="grid gap-6 md:grid-cols-[19rem_minmax(0,1fr)]">
          <div className="hidden rounded-xl bg-muted p-4 md:block"><Mini title={start.name} data={preview} company={company} blank className="rounded-sm shadow-lg" /></div>
          <form className="flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); if (wish.trim()) onWrite({ ...base, title: title.trim(), wish: wish.trim(), model: modelOf(start), files: [] }); else create.mutate(undefined); }}>
            <DialogHeader><DialogTitle>{start.name}</DialogTitle><DialogDescription>{start.about}</DialogDescription></DialogHeader>
            <Field label="Project" htmlFor="sd-p" hint="Names, address and quantities come from it."><ProjectPick id="sd-p" value={project} onChange={(p) => { setProject(p); if (!other) setName(null); }} /></Field>
            {kind.party !== "To" || start.id !== "blank" ? (
              <Field label={kind.party} htmlFor="sd-w" optional>
                {other && parties.length ? <Combobox id="sd-w" value={who} onChange={setName} allowCustom placeholder="Pick or type a name" items={parties.map((p) => ({ value: p.name, label: p.name, hint: p.trade }))} /> : <Input id="sd-w" value={who} maxLength={200} onChange={(e) => setName(e.target.value)} />}
              </Field>
            ) : null}
            <Field label="Name of the document" htmlFor="sd-t"><Input id="sd-t" value={title} maxLength={200} placeholder={usual} onChange={(e) => setTitle(e.target.value)} /></Field>
            {table && !wish.trim() && <label className="flex items-start gap-2.5 text-sm"><Checkbox checked={take} onCheckedChange={(v) => setTake(v === true)} className="mt-0.5" /> <span>Fill the table with {table.name}</span></label>}
            {samples && !wish.trim() && <label className="flex items-start gap-2.5 text-sm"><Checkbox checked={keep} onCheckedChange={(v) => setWants(v === true)} className="mt-0.5" /> <span>Keep the example lines to write over<span className="block text-xs text-muted-foreground">{project && source.data && !source.data.estimate && ["boq", "quotation", "proposal", "purchase_order", "enquiry"].includes(start.kind) ? "This project has no finished estimate yet, so its own quantities cannot be filled in." : "Their quantities and rates are made up."}</span></span></label>}
            {ai && start.id !== "blank" && (
              <Field label={<span className="inline-flex items-center gap-1.5"><Sparkles className="size-3.5 text-[#a87a00] dark:text-brand" /> Let the assistant fill it in</span>} htmlFor="sd-a" optional>
                <Textarea id="sd-a" value={wish} maxLength={8000} className="min-h-20" placeholder={"Say it in your words, e.g. 200 bags of PPC cement at 410 and 5 tonnes of 12 mm steel, delivery by Friday, 30 days credit"} onChange={(e) => setWish(e.target.value)} />
              </Field>
            )}
            {CHECK_WITH[start.kind] && <p className="text-xs text-muted-foreground">{CHECK_WITH[start.kind]}</p>}
            <div className="mt-auto flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
              <Button type="submit" disabled={!ready} loading={create.isPending || create.isSuccess}>{wish.trim() ? <><Sparkles /> Write it</> : <><FileText /> Open the document</>}</Button>
            </div>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
