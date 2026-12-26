"use client";
import * as React from "react";
import Link from "next/link";
import { AlertTriangle, Camera, CheckCircle2, ClipboardCheck, Eye, EyeOff, FileCheck2, FileText, FileUp, Pencil, Plus, Trash2, Wrench } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { may, useAuth } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { works } from "@/lib/works/api";
import { useChecks, useDefects, useDo, useDocuments, useLists, useParties } from "@/lib/works/hooks";
import { sitePhoto } from "@/lib/works/picture";
import type { Check, Defect, Result, SiteDocument } from "@/lib/works/types";
import { DEFECT, DOCUMENTS, today } from "@/lib/works/words";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { EmptyState } from "@/components/ui/states";
import { FileImage, Load, PhotoInput, SitePage, Tick } from "./bits";

type View = "checks" | "defects" | "handover";

export function QualityPage() {
  const [view, setView] = React.useState<View>("checks");
  return (
    <SitePage
      title="Quality and handover"
      description="Check each stage before the next one hides it, repair what is not right, hand over with papers."
      actions={<Segmented aria-label="Show" value={view} onChange={setView} options={[{ value: "checks", label: "Checks", icon: <ClipboardCheck /> }, { value: "defects", label: "Defects", icon: <Wrench /> }, { value: "handover", label: "Handover", icon: <FileCheck2 /> }]} />}
    >
      {({ id }) => (view === "checks" ? <Checks id={id} /> : view === "defects" ? <Defects id={id} /> : <Handover id={id} />)}
    </SitePage>
  );
}

// ── checks ──

function Checks({ id }: { id: string }) {
  const edit = may(useAuth().user, "site");
  const checks = useChecks(id);
  const lists = useLists();
  const [starting, setStarting] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState<string | null>(null);
  return (
    <Load q={checks}>
      {(all) => {
        const current = all.find((c) => c.id === open);
        return (
          <div className="grid items-start gap-6 xl:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Checks done and going on</CardTitle></CardHeader>
              {!all.length ? (
                <EmptyState compact icon={<ClipboardCheck />} title="No checks yet" description="Choose a ready checklist, walk through its points on the phone, and everything marked “to fix” goes on the defect list by itself." />
              ) : (
                <ul className="divide-y border-t">
                  {all.map((c) => {
                    const fix = c.points.filter((p) => p.result === "fix").length;
                    const seen = c.points.filter((p) => p.result).length;
                    return (
                      <li key={c.id}>
                        <button type="button" onClick={() => setOpen(c.id)} className="flex w-full items-center justify-between gap-3 px-5 py-3 text-left transition hover:bg-accent/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                          <span className="min-w-0"><span className="block truncate text-sm font-medium">{c.title}</span><span className="block truncate text-xs text-muted-foreground">{[c.place, c.by_name, formatDate(c.done_at ?? c.created_at)].filter(Boolean).join(" · ")}</span></span>
                          {!c.done_at ? <Badge variant="info">{seen} of {c.points.length}</Badge> : fix ? <Badge variant="warning">{fix} to fix</Badge> : <Badge variant="success">All right</Badge>}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
            {edit && (
              <Card>
                <CardHeader className="flex-row items-center justify-between"><CardTitle>Start a check</CardTitle><Button size="sm" variant="outline" onClick={() => setStarting("own")}><Plus /> Own checklist</Button></CardHeader>
                <ul className="divide-y border-t">
                  {lists.data?.map((l) => {
                    const done = all.filter((c) => c.list === l.key && c.done_at).length;
                    return (
                      <li key={l.key} className="flex items-center justify-between gap-3 px-5 py-2.5">
                        <span className="min-w-0"><span className="block text-sm font-medium">{l.title}</span><span className="block text-xs text-muted-foreground">{l.stage} · {l.points.length} points{done ? ` · done ${done}×` : ""}</span></span>
                        <Button size="xs" variant="soft" onClick={() => setStarting(l.key)}>Start</Button>
                      </li>
                    );
                  })}
                </ul>
                <p className="border-t px-5 py-3 text-xs text-muted-foreground">General good practice. Have your engineer go through the lists once and add your own points where needed.</p>
              </Card>
            )}
            {starting && <StartCheck id={id} list={starting} title={lists.data?.find((l) => l.key === starting)?.title} onClose={() => setStarting(null)} onDone={setOpen} />}
            <Sheet open={!!current} onOpenChange={(o) => !o && setOpen(null)}>
              <SheetContent className="sm:max-w-2xl">{current && <RunCheck key={current.id + (current.done_at ?? "")} c={current} edit={edit && !current.done_at} onClose={() => setOpen(null)} />}</SheetContent>
            </Sheet>
          </div>
        );
      }}
    </Load>
  );
}

function StartCheck({ id, list, title, onClose, onDone }: { id: string; list: string; title?: string; onClose: () => void; onDone: (check: string) => void }) {
  const own = list === "own";
  const [v, setV] = React.useState({ title: "", place: "", points: "" });
  const points = v.points.split("\n").map((p) => p.trim()).filter(Boolean);
  const save = useDo(() => works.addCheck(id, own ? { title: v.title, place: v.place, points } : { list, place: v.place }), { then: (r) => (onClose(), onDone(r.id)) });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), save.mutate(undefined))}>
          <DialogHeader><DialogTitle>{own ? "Your own checklist" : title}</DialogTitle><DialogDescription>One check for one place, so it is clear what was looked at.</DialogDescription></DialogHeader>
          {own && <Field label="Title" htmlFor="ck-t"><Input id="ck-t" required maxLength={150} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>}
          <Field label="Where" htmlFor="ck-p"><Input id="ck-p" autoFocus={!own} maxLength={150} placeholder="e.g. First floor, bathroom 2" value={v.place} onChange={(e) => setV({ ...v, place: e.target.value })} /></Field>
          {own && <Field label="Points to check" htmlFor="ck-l" hint="One on each line"><Textarea id="ck-l" required className="min-h-36" value={v.points} onChange={(e) => setV({ ...v, points: e.target.value })} /></Field>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={own && !points.length} loading={save.isPending}>Start</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const MARKS: { value: Result; label: string; on: string }[] = [
  { value: "ok", label: "OK", on: "bg-success text-white" },
  { value: "fix", label: "To fix", on: "bg-danger text-white" },
  { value: "na", label: "Not here", on: "bg-foreground text-background" },
];

function RunCheck({ c, edit, onClose }: { c: Check; edit: boolean; onClose: () => void }) {
  const [marks, setMarks] = React.useState(() => c.points.map((p) => ({ result: p.result, note: p.note })));
  const [sure, setSure] = React.useState(false);
  const save = useDo((finish: boolean) => works.saveCheck(c.id, { place: c.place, marks, finish }), {
    done: (r, finish) => (!finish ? "Saved, go on later" : r.defects ? `Finished. ${r.defects} point${r.defects === 1 ? "" : "s"} went on the defect list` : "Finished, all right"),
    then: onClose,
  });
  const remove = useDo(() => works.deleteCheck(c.id), { done: "Deleted", then: onClose });
  const set = (i: number, p: Partial<(typeof marks)[number]>) => setMarks(marks.map((m, k) => (k === i ? { ...m, ...p } : m)));
  const left = marks.filter((m) => !m.result).length;
  return (
    <>
      <SheetHeader>
        <SheetTitle>{c.title}</SheetTitle>
        <SheetDescription>{[c.place, c.by_name, c.done_at ? `finished ${formatDate(c.done_at)}` : null].filter(Boolean).join(" · ")}</SheetDescription>
      </SheetHeader>
      <SheetBody className="p-0">
        <ol className="divide-y">
          {c.points.map((p, i) => (
            <li key={i} className="space-y-2 px-6 py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
                <p className="min-w-48 flex-1 text-sm">{p.text}</p>
                <div role="radiogroup" aria-label={p.text} className="flex rounded-lg bg-muted p-0.5">
                  {MARKS.map((m) => (
                    <button key={m.value} type="button" role="radio" aria-checked={marks[i].result === m.value} disabled={!edit} onClick={() => set(i, { result: m.value })} className={cn("h-8 rounded-md px-3 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", marks[i].result === m.value ? m.on : "text-muted-foreground enabled:hover:text-foreground")}>
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
              {marks[i].result === "fix" && (edit ? <Input aria-label="What is wrong" maxLength={500} placeholder="What is wrong?" value={marks[i].note} onChange={(e) => set(i, { note: e.target.value })} /> : p.note && <p className="text-xs text-danger-soft-foreground">{p.note}</p>)}
            </li>
          ))}
        </ol>
      </SheetBody>
      {edit && (
        <div className="flex flex-wrap items-center gap-2 border-t p-4">
          <Button size="icon-sm" variant="ghost" aria-label="Delete this check" onClick={() => setSure(true)}><Trash2 /></Button>
          <span className="mr-auto text-xs text-muted-foreground">{left ? `${left} point${left === 1 ? "" : "s"} left` : "Every point looked at"}</span>
          <Button variant="outline" disabled={save.isPending} onClick={() => save.mutate(false)}>Save for later</Button>
          <Button disabled={left > 0} loading={save.isPending} onClick={() => save.mutate(true)}><CheckCircle2 /> Finish</Button>
        </div>
      )}
      <ConfirmDialog open={sure} onOpenChange={setSure} title="Delete this check?" confirmLabel="Delete" destructive loading={remove.isPending} onConfirm={() => remove.mutate(undefined)} />
    </>
  );
}

// ── defects ──

function Defects({ id }: { id: string }) {
  const { user } = useAuth();
  const edit = may(user, "site");
  const add = edit || may(user, "customer");
  const defects = useDefects(id);
  const [which, setWhich] = React.useState<"now" | "all">("now");
  const [open, setOpen] = React.useState<{ defect?: Defect } | null>(null);
  return (
    <Load q={defects}>
      {(all) => {
        const list = all.filter((d) => which === "all" || d.status !== "closed");
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Segmented aria-label="Which" value={which} onChange={setWhich} options={[{ value: "now", label: `Not closed (${all.filter((d) => d.status !== "closed").length})` }, { value: "all", label: `All (${all.length})` }]} />
              {add && <Button onClick={() => setOpen({})}><Plus /> Add a defect</Button>}
            </div>
            {!list.length ? (
              <Card><EmptyState icon={<CheckCircle2 />} title={all.length ? "Everything is closed" : "No defects"} description="Points marked “to fix” in a check, and what the customer reports, appear here." /></Card>
            ) : (
              <ul className="grid gap-4 lg:grid-cols-2">{list.map((d) => <DefectCard key={d.id} d={d} edit={edit} onEdit={() => setOpen({ defect: d })} />)}</ul>
            )}
            {open && <DefectDialog id={id} d={open.defect} photos={edit} onClose={() => setOpen(null)} />}
          </div>
        );
      }}
    </Load>
  );
}

function DefectCard({ d, edit, onEdit }: { d: Defect; edit: boolean; onEdit: () => void }) {
  const [now] = React.useState(today);
  const [photo, setPhoto] = React.useState<"before" | "after" | null>(null);
  const step = useDo((status: Defect["status"]) => works.changeDefect(d.id, { ...d, status }), { done: (_, s) => ({ open: "Open again", fixed: "Marked as repaired", closed: "Closed" })[s] });
  return (
    <li className="flex flex-col rounded-xl border bg-card p-4 shadow-xs">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="tabular mr-1 text-xs text-muted-foreground">No. {d.number}</span>
        <Badge variant={DEFECT[d.status].variant}>{DEFECT[d.status].label}</Badge>
        {d.urgent && d.status !== "closed" && <Badge variant="danger"><AlertTriangle /> Urgent</Badge>}
        {d.customer && <Badge variant="info">From the customer</Badge>}
      </div>
      <p className="mt-2 text-sm font-medium">{d.title}</p>
      {d.note && <p className="mt-0.5 whitespace-pre-line text-xs text-muted-foreground">{d.note}</p>}
      <p className="mt-1.5 text-xs text-muted-foreground">
        {[d.place, d.party && `for ${d.party}`].filter(Boolean).join(" · ")}
        {d.due_on && <span className={cn(d.status === "open" && d.due_on < now && "font-medium text-danger")}>{(d.place || d.party) && " · "}until {formatDate(d.due_on)}</span>}
        {d.closed_at && ` · closed by ${d.closed_by}, ${formatDate(d.closed_at)}`}
      </p>
      {(d.before_id || d.after_id) && (
        <div className="mt-3 grid grid-cols-2 gap-2 text-[11px] text-muted-foreground">
          {d.before_id && <figure><FileImage id={d.before_id} alt="Before" className="aspect-[4/3] w-full rounded-lg" /><figcaption className="mt-1">Before</figcaption></figure>}
          {d.after_id && <figure><FileImage id={d.after_id} alt="After" className="aspect-[4/3] w-full rounded-lg" /><figcaption className="mt-1">After</figcaption></figure>}
        </div>
      )}
      {edit && (
        <div className="mt-auto flex flex-wrap gap-2 pt-3">
          {d.status === "open" && <Button size="xs" loading={step.isPending} onClick={() => step.mutate("fixed")}>Repaired</Button>}
          {d.status === "fixed" && <><Button size="xs" loading={step.isPending} onClick={() => step.mutate("closed")}>Checked, close it</Button><Button size="xs" variant="outline" disabled={step.isPending} onClick={() => step.mutate("open")}>Not right yet</Button></>}
          {d.status === "closed" && <Button size="xs" variant="outline" disabled={step.isPending} onClick={() => step.mutate("open")}>Open again</Button>}
          {d.status !== "closed" && <Button size="xs" variant="outline" onClick={() => setPhoto(d.before_id ? "after" : "before")}><Camera /> {d.before_id ? "Photo after repair" : "Photo"}</Button>}
          <Button size="xs" variant="ghost" onClick={onEdit}><Pencil /> Change</Button>
        </div>
      )}
      {photo && <DefectPhoto d={d} first={photo} onClose={() => setPhoto(null)} />}
    </li>
  );
}

function DefectPhoto({ d, first, onClose }: { d: Defect; first: "before" | "after"; onClose: () => void }) {
  const [files, setFiles] = React.useState<File[]>([]);
  const [when, setWhen] = React.useState(first);
  const save = useDo(async () => works.defectPhoto(d.id, await sitePhoto(files[0]), files[0].name, when), { done: when === "after" ? "Added and marked as repaired" : "Photo added", then: onClose });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Photo</DialogTitle><DialogDescription>{d.title}</DialogDescription></DialogHeader>
        <Segmented aria-label="When" value={when} onChange={setWhen} options={[{ value: "before", label: "The defect" }, { value: "after", label: "After the repair" }]} />
        <PhotoInput files={files} onFiles={setFiles} multiple={false} />
        <DialogFooter><Button variant="outline" onClick={onClose}>Cancel</Button><Button disabled={!files.length} loading={save.isPending} onClick={() => save.mutate(undefined)}>Add photo</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DefectDialog({ id, d, photos, onClose }: { id: string; d?: Defect; photos: boolean; onClose: () => void }) {
  const parties = useParties();
  const [v, setV] = React.useState({ title: d?.title ?? "", place: d?.place ?? "", note: d?.note ?? "", urgent: d?.urgent ?? false, party_id: d?.party_id ?? null, due_on: d?.due_on ?? "" });
  const [files, setFiles] = React.useState<File[]>([]);
  const [sure, setSure] = React.useState(false);
  const save = useDo(
    async () => {
      const b = { ...v, due_on: v.due_on || null };
      if (d) return works.changeDefect(d.id, { ...b, status: d.status });
      const made = await works.addDefect(id, b);
      if (files.length) await sitePhoto(files[0]).then((f) => works.defectPhoto(made.id, f, files[0].name, "before")).catch((e) => toast.error("The defect is entered, but its photo could not be added", { description: errorMessage(e) }));
    },
    { done: "Saved", then: onClose },
  );
  const remove = useDo(() => works.deleteDefect(d!.id), { done: "Deleted", then: onClose });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), save.mutate(undefined))}>
          <DialogHeader><DialogTitle>{d ? `Defect ${d.number}` : "Add a defect"}</DialogTitle><DialogDescription>Say what is wrong and where, so it can be found without you.</DialogDescription></DialogHeader>
          <Field label="What is wrong" htmlFor="df-t"><Input id="df-t" required autoFocus maxLength={300} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Where" htmlFor="df-p" optional><Input id="df-p" maxLength={150} value={v.place} onChange={(e) => setV({ ...v, place: e.target.value })} /></Field>
            <Field label="Repair until" htmlFor="df-d" optional><Input id="df-d" type="date" value={v.due_on} onChange={(e) => setV({ ...v, due_on: e.target.value })} /></Field>
          </div>
          <Field label="Who repairs it" htmlFor="df-w" optional><Select id="df-w" value={v.party_id} allowNone noneLabel="Not decided" placeholder="Not decided" onChange={(party_id) => setV({ ...v, party_id })} options={(parties.data ?? []).map((p) => ({ value: p.id, label: p.trade ? `${p.name} · ${p.trade}` : p.name }))} /></Field>
          <Field label="Note" htmlFor="df-n" optional><Textarea id="df-n" className="min-h-16" maxLength={1000} value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} /></Field>
          {!d && photos && <PhotoInput files={files} onFiles={setFiles} multiple={false} />}
          <Tick checked={v.urgent} onChange={(urgent) => setV({ ...v, urgent })}>Urgent, e.g. water or danger</Tick>
          <DialogFooter>
            {d && !d.customer && <Button type="button" variant="ghost" className="mr-auto" onClick={() => setSure(true)}><Trash2 /> Delete</Button>}
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={save.isPending}>Save</Button>
          </DialogFooter>
        </form>
        <ConfirmDialog open={sure} onOpenChange={setSure} title="Delete this defect?" description="Its photos go too." confirmLabel="Delete" destructive loading={remove.isPending} onConfirm={() => remove.mutate(undefined)} />
      </DialogContent>
    </Dialog>
  );
}

// ── handover ──

function Handover({ id }: { id: string }) {
  const { user } = useAuth();
  const see = may(user, "see_cost");
  const add = may(user, "site") || may(user, "customer");
  const edit = may(user, "customer");
  const docs = useDocuments(id, see);
  const defects = useDefects(id);
  const checks = useChecks(id);
  const [open, setOpen] = React.useState(false);
  const [gone, setGone] = React.useState<SiteDocument | null>(null);
  const change = useDo((a: { id: string; shown: boolean }) => works.changeDocument(a.id, { shown: a.shown }));
  const remove = useDo((d: string) => works.deleteDocument(d), { done: "Deleted", then: () => setGone(null) });
  const left = defects.data?.filter((d) => d.status !== "closed").length ?? 0;
  const running = checks.data?.filter((c) => !c.done_at).length ?? 0;
  const show = async (d: SiteDocument) => {
    // opened before the download, or the browser blocks it
    const tab = window.open("", "_blank");
    try {
      const url = await api.files.objectUrl(d.file_id);
      if (tab) tab.location.href = url;
    } catch (e) {
      tab?.close();
      toast.error(errorMessage(e));
    }
  };
  return (
    <div className="space-y-6">
      {defects.data && checks.data && (
        <Callout
          title={left || running ? "Not ready for handover yet" : "Ready for handover"}
          action={<Button size="sm" variant="outline" asChild><Link href={`/report/handover/${id}`} target="_blank"><FileText /> Handover report</Link></Button>}
        >
          {left || running ? [left && `${left} defect${left === 1 ? " is" : "s are"} not closed`, running && `${running} check${running === 1 ? " is" : "s are"} not finished`].filter(Boolean).join(" and ") + "." : "No open defects and no unfinished checks. Print the report for both signatures."}
        </Callout>
      )}
      <Card className="overflow-hidden">
        <CardHeader className="flex-row items-center justify-between">
          <CardTitle>Documents</CardTitle>
          {add && <Button size="sm" onClick={() => setOpen(true)}><FileUp /> Add documents</Button>}
        </CardHeader>
        {!see ? <p className="border-t p-5 text-sm text-muted-foreground">You can add test reports and manuals. Agreements and other papers are not shown to your role.</p> : (
          <Load q={docs}>
            {(list) => !list.length ? <EmptyState compact icon={<FileText />} title="No documents yet" description="Agreement, certificates, warranties and manuals, ready for the customer in one place." /> : (
              <ul className="divide-y border-t">
                {list.map((d) => (
                  <li key={d.id} className="flex items-center gap-3 px-5 py-2.5">
                    <FileText className="size-4 shrink-0 text-muted-foreground" />
                    <button type="button" onClick={() => void show(d)} className="min-w-0 flex-1 rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                      <span className="block truncate text-sm font-medium hover:underline">{d.title}</span>
                      <span className="block text-xs text-muted-foreground">{d.kind} · {formatDate(d.created_at)} · {d.by_name}</span>
                    </button>
                    {edit ? (
                      <>
                        <Button size="xs" variant="ghost" disabled={change.isPending} onClick={() => change.mutate({ id: d.id, shown: !d.shown })} title={d.shown ? "The customer sees it. Click to hide" : "Only you see it. Click to show"}>{d.shown ? <><Eye /> <span className="max-sm:sr-only">Customer sees it</span></> : <><EyeOff /> <span className="max-sm:sr-only">Internal</span></>}</Button>
                        <Button size="icon-xs" variant="ghost" aria-label={`Delete ${d.title}`} onClick={() => setGone(d)}><Trash2 /></Button>
                      </>
                    ) : !d.shown && <Badge>Internal</Badge>}
                  </li>
                ))}
              </ul>
            )}
          </Load>
        )}
      </Card>
      {open && <AddDocuments id={id} onClose={() => setOpen(false)} />}
      <ConfirmDialog open={!!gone} onOpenChange={(o) => !o && setGone(null)} title={`Delete “${gone?.title}”?`} description="It can't be brought back." confirmLabel="Delete" destructive loading={remove.isPending} onConfirm={() => gone && remove.mutate(gone.id)} />
    </div>
  );
}

function AddDocuments({ id, onClose }: { id: string; onClose: () => void }) {
  const [file, setFile] = React.useState<File | null>(null);
  const [v, setV] = React.useState({ kind: DOCUMENTS[0], title: "", shown: true });
  const save = useDo(() => works.addDocument(id, file!, file!.name, v), { done: "Document added", then: onClose });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), file && save.mutate(undefined))}>
          <DialogHeader><DialogTitle>Add a document</DialogTitle><DialogDescription>PDF or a photo of the paper.</DialogDescription></DialogHeader>
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-xl border-2 border-dashed p-6 text-center text-sm transition focus-within:ring-2 focus-within:ring-ring hover:bg-accent/40">
            <FileUp className="size-5 text-muted-foreground" />
            <span className="font-medium">{file?.name ?? "Choose a file"}</span>
            <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                setFile(f);
                setV((x) => ({ ...x, title: x.title || f.name.replace(/\.[^.]+$/, "") }));
              }
            }} />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Kind" htmlFor="dc-k"><Combobox id="dc-k" value={v.kind} items={DOCUMENTS.map((d) => ({ value: d, label: d }))} allowCustom onChange={(kind) => setV({ ...v, kind })} /></Field>
            <Field label="Title" htmlFor="dc-t"><Input id="dc-t" required maxLength={150} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
          </div>
          <Tick checked={v.shown} onChange={(shown) => setV({ ...v, shown })}>Show it on the customer page</Tick>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={!file} loading={save.isPending}>Add</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
