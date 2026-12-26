"use client";
import * as React from "react";
import { ArrowDown, ArrowUp, Camera, Check, Eye, EyeOff, ImagePlus, ListChecks, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { may, useAuth } from "@/lib/auth";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { works } from "@/lib/works/api";
import { useDo, usePhotos } from "@/lib/works/hooks";
import { sitePhoto } from "@/lib/works/picture";
import type { SitePhoto, Stage } from "@/lib/works/types";
import { progressOf, today } from "@/lib/works/words";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Select } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { EmptyState } from "@/components/ui/states";
import { FileImage, Load, PhotoInput, SitePage, Tick } from "./bits";

export function ProgressPage() {
  const edit = may(useAuth().user, "site");
  const [open, setOpen] = React.useState<"photos" | "stages" | null>(null);
  return (
    <SitePage
      title="Progress"
      description="How far each stage is, with photos from the site."
      actions={
        edit && (
          <>
            <Button variant="outline" onClick={() => setOpen("stages")}><ListChecks /> Edit stages</Button>
            <Button onClick={() => setOpen("photos")}><Camera /> Add photos</Button>
          </>
        )
      }
    >
      {({ id, stages }) => (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
          <Card>
            <CardHeader>
              <div className="flex items-baseline justify-between">
                <CardTitle>Stages</CardTitle>
                <span className="tabular text-sm font-semibold">{progressOf(stages)}% done</span>
              </div>
              <Progress value={progressOf(stages)} />
            </CardHeader>
            <ol className="divide-y border-t">
              {stages.map((s) => <StageRow key={`${s.id}:${s.percent}`} stage={s} edit={edit} />)}
            </ol>
          </Card>
          <Photos id={id} stages={stages} edit={edit} onAdd={() => setOpen("photos")} />
          {open === "photos" && <AddPhotos id={id} stages={stages} onClose={() => setOpen(null)} />}
          {open === "stages" && <EditStages id={id} stages={stages} onClose={() => setOpen(null)} />}
        </div>
      )}
    </SitePage>
  );
}

function StageRow({ stage, edit }: { stage: Stage; edit: boolean }) {
  const [value, setValue] = React.useState(stage.percent);
  const [now] = React.useState(today);
  const save = useDo((p: number) => works.progress(stage.id, p), {
    done: (r, p) => (p === 100 ? `${stage.name} is finished${r.asked ? `. ${r.asked === 1 ? "A payment is" : `${r.asked} payments are`} now due from the customer` : ""}` : null),
    failed: () => (setValue(stage.percent), false),
  });
  const late = !stage.done_on && stage.end_on && stage.end_on < now;
  return (
    <li className="space-y-2.5 px-5 py-3.5">
      <div className="flex items-center justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2">
          <span className={cn("flex size-5 shrink-0 items-center justify-center rounded-full border text-[10px]", stage.done_on ? "border-transparent bg-success text-white" : value > 0 ? "border-brand bg-brand" : "")}>{stage.done_on && <Check className="size-3" />}</span>
          <span className="truncate text-sm font-medium">{stage.name}</span>
          {late && <Badge variant="danger">Late</Badge>}
        </span>
        <span className="tabular shrink-0 text-xs text-muted-foreground">
          {stage.done_on ? `Finished ${formatDate(stage.done_on)}` : stage.end_on ? `Until ${formatDate(stage.end_on)}` : stage.start_on ? `From ${formatDate(stage.start_on)}` : ""}
        </span>
      </div>
      {edit ? (
        <div className="flex items-center gap-3">
          <Slider aria-label={`${stage.name}, percent done`} value={[value]} max={100} step={5} disabled={save.isPending} onValueChange={([v]) => setValue(v)} onValueCommit={([v]) => v !== stage.percent && save.mutate(v)} />
          <span className="tabular w-10 shrink-0 text-right text-xs font-medium">{value}%</span>
        </div>
      ) : (
        <Progress value={value} />
      )}
    </li>
  );
}

function Photos({ id, stages, edit, onAdd }: { id: string; stages: Stage[]; edit: boolean; onAdd: () => void }) {
  const photos = usePhotos(id);
  const [stage, setStage] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState<string | null>(null);
  return (
    <Load q={photos}>
      {(all) => {
        const list = all.filter((p) => !stage || p.stage_id === stage);
        const days = [...new Set(list.map((p) => p.taken_on))];
        const used = stages.filter((s) => all.some((p) => p.stage_id === s.id));
        const shown = all.find((p) => p.id === open);
        return (
          <Card>
            <CardHeader className="flex-row items-center justify-between gap-3">
              <CardTitle>Photos</CardTitle>
              {used.length > 0 && <div className="w-52"><Select value={stage} onChange={setStage} allowNone noneLabel="All stages" placeholder="All stages" options={used.map((s) => ({ value: s.id, label: s.name }))} /></div>}
            </CardHeader>
            <CardContent className="space-y-6">
              {!all.length ? (
                <EmptyState compact icon={<Camera />} title="No photos yet" description="A few photos a week keep the customer calm and are your proof later." action={edit && <Button size="sm" onClick={onAdd}><ImagePlus /> Add photos</Button>} />
              ) : (
                days.map((d) => (
                  <section key={d} className="space-y-2">
                    <h3 className="text-xs font-medium text-muted-foreground">{formatDate(d)}</h3>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 2xl:grid-cols-4">
                      {list.filter((p) => p.taken_on === d).map((p) => (
                        <button key={p.id} type="button" onClick={() => setOpen(p.id)} className="group relative overflow-hidden rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`Open photo ${p.note || stages.find((s) => s.id === p.stage_id)?.name || ""}`}>
                          <FileImage id={p.file_id} alt={p.note} className="aspect-[4/3] w-full transition duration-300 group-hover:scale-[1.03]" />
                          {(p.note || p.stage_id) && <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/75 to-transparent px-2.5 pb-1.5 pt-6 text-xs text-white">{p.note || stages.find((s) => s.id === p.stage_id)?.name}</span>}
                          {!p.shown && <span className="absolute right-1.5 top-1.5 flex items-center gap-1 rounded-full bg-black/65 px-2 py-0.5 text-[10px] text-white"><EyeOff className="size-3" /> Internal</span>}
                        </button>
                      ))}
                    </div>
                  </section>
                ))
              )}
            </CardContent>
            {shown && <OnePhoto photo={shown} stage={stages.find((s) => s.id === shown.stage_id)?.name} edit={edit} onClose={() => setOpen(null)} />}
          </Card>
        );
      }}
    </Load>
  );
}

function OnePhoto({ photo, stage, edit, onClose }: { photo: SitePhoto; stage?: string; edit: boolean; onClose: () => void }) {
  const [note, setNote] = React.useState(photo.note);
  const [sure, setSure] = React.useState(false);
  const save = useDo((b: { note?: string; shown?: boolean }) => works.changePhoto(photo.id, b), { done: "Saved" });
  const remove = useDo(() => works.deletePhoto(photo.id), { done: "Photo deleted", then: onClose });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{stage ?? "Site photo"}</DialogTitle>
          <DialogDescription>{formatDate(photo.taken_on)} · {photo.by_name}</DialogDescription>
        </DialogHeader>
        <FileImage id={photo.file_id} alt={photo.note} className="max-h-[60vh] w-full rounded-lg object-contain" />
        {edit ? (
          <div className="flex flex-wrap items-center gap-2">
            <Input aria-label="Note" className="min-w-48 flex-1" placeholder="Note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
            {note !== photo.note && <Button size="sm" loading={save.isPending} onClick={() => save.mutate({ note })}>Save note</Button>}
            <Button size="sm" variant="outline" disabled={save.isPending} onClick={() => save.mutate({ shown: !photo.shown })}>{photo.shown ? <><EyeOff /> Hide from customer</> : <><Eye /> Show to customer</>}</Button>
            <Button size="icon-sm" variant="ghost" aria-label="Delete photo" onClick={() => setSure(true)}><Trash2 /></Button>
          </div>
        ) : (
          photo.note && <p className="text-sm">{photo.note}</p>
        )}
        <ConfirmDialog open={sure} onOpenChange={setSure} title="Delete this photo?" description="It can't be brought back. To keep it only for yourselves, hide it from the customer." confirmLabel="Delete" destructive loading={remove.isPending} onConfirm={() => remove.mutate(undefined)} />
      </DialogContent>
    </Dialog>
  );
}

function AddPhotos({ id, stages, onClose }: { id: string; stages: Stage[]; onClose: () => void }) {
  const current = stages.find((s) => s.percent > 0 && !s.done_on) ?? stages.find((s) => !s.done_on);
  const [files, setFiles] = React.useState<File[]>([]);
  const [v, setV] = React.useState({ note: "", stage_id: current?.id ?? null, taken_on: today(), shown: true });
  const [at, setAt] = React.useState(0);
  const save = useDo(
    async () => {
      let sent = 0;
      try {
        for (const f of files) {
          setAt(sent + 1);
          await works.addPhoto(id, await sitePhoto(f), f.name, v);
          sent++;
        }
      } catch (e) {
        if (!sent) throw e;
        toast.error(errorMessage(e), { description: `${sent} of ${files.length} photos were added. The others are still in the window.` });
        setFiles(files.slice(sent));
      }
      return sent;
    },
    { done: (n) => `${n} photo${n === 1 ? "" : "s"} added`, then: (n) => n === files.length && onClose() },
  );
  return (
    <Dialog open onOpenChange={(o) => !o && !save.isPending && onClose()}>
      <DialogContent>
        <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), files.length && save.mutate(undefined))}>
          <DialogHeader>
            <DialogTitle>Add photos</DialogTitle>
            <DialogDescription>They are made smaller first, so it also works on a slow connection.</DialogDescription>
          </DialogHeader>
          <PhotoInput files={files} onFiles={setFiles} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Stage" htmlFor="ph-stage"><Select id="ph-stage" value={v.stage_id} onChange={(s) => setV({ ...v, stage_id: s })} allowNone noneLabel="No stage" options={stages.map((s) => ({ value: s.id, label: s.name }))} /></Field>
            <Field label="Taken on" htmlFor="ph-on"><Input id="ph-on" type="date" required max={today()} value={v.taken_on} onChange={(e) => setV({ ...v, taken_on: e.target.value })} /></Field>
          </div>
          <Field label="Note" htmlFor="ph-note" optional><Textarea id="ph-note" className="min-h-16" maxLength={500} placeholder="e.g. Slab of the first floor cast" value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} /></Field>
          <Tick checked={v.shown} onChange={(shown) => setV({ ...v, shown })}>Show them on the customer page</Tick>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={save.isPending} onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={!files.length} loading={save.isPending}>{save.isPending ? `Sending ${at} of ${files.length}` : `Add ${files.length || ""} photo${files.length === 1 ? "" : "s"}`}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

type Row = { key: string; id?: string; name: string; start_on: string; end_on: string };
function EditStages({ id, stages, onClose }: { id: string; stages: Stage[]; onClose: () => void }) {
  const [rows, setRows] = React.useState<Row[]>(() => stages.map((s) => ({ key: s.id, id: s.id, name: s.name, start_on: s.start_on ?? "", end_on: s.end_on ?? "" })));
  const save = useDo(() => works.saveStages(id, rows.map((r) => ({ id: r.id, name: r.name, start_on: r.start_on || null, end_on: r.end_on || null }))), { done: "Stages saved", then: onClose });
  const set = (i: number, p: Partial<Row>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...p } : r)));
  const move = (i: number, by: number) => setRows(rows.map((r, k) => (k === i ? rows[i + by] : k === i + by ? rows[i] : r)));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl">
        <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), save.mutate(undefined))}>
          <DialogHeader>
            <DialogTitle>Stages of the work</DialogTitle>
            <DialogDescription>The customer sees these names and dates. Photos and payments of a removed stage stay.</DialogDescription>
          </DialogHeader>
          <ul className="space-y-2">
            {rows.map((r, i) => (
              <li key={r.key} className="flex flex-wrap items-center gap-2 rounded-lg border p-2 sm:flex-nowrap">
                <Input aria-label="Name" required maxLength={80} value={r.name} onChange={(e) => set(i, { name: e.target.value })} className="min-w-44 flex-1" />
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground">From <Input type="date" value={r.start_on} onChange={(e) => set(i, { start_on: e.target.value })} className="w-36" /></label>
                <label className="flex items-center gap-1.5 text-xs text-muted-foreground">to <Input type="date" value={r.end_on} min={r.start_on} onChange={(e) => set(i, { end_on: e.target.value })} className="w-36" /></label>
                <span className="flex">
                  <Button type="button" size="icon-xs" variant="ghost" aria-label={`Move ${r.name} up`} disabled={!i} onClick={() => move(i, -1)}><ArrowUp /></Button>
                  <Button type="button" size="icon-xs" variant="ghost" aria-label={`Move ${r.name} down`} disabled={i === rows.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
                  <Button type="button" size="icon-xs" variant="ghost" aria-label={`Remove ${r.name}`} disabled={rows.length === 1} onClick={() => setRows(rows.filter((_, k) => k !== i))}><Trash2 /></Button>
                </span>
              </li>
            ))}
          </ul>
          <Button type="button" size="sm" variant="outline" onClick={() => setRows([...rows, { key: crypto.randomUUID(), name: "", start_on: "", end_on: "" }])}><Plus /> Add a stage</Button>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={save.isPending}>Save stages</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
