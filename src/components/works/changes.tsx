"use client";
import * as React from "react";
import { CheckCheck, FilePlus2, Hammer, MessageCircle, Pencil, PhoneCall, Send, Trash2, Undo2 } from "lucide-react";
import { may, useAuth } from "@/lib/auth";
import { formatDate, formatINR } from "@/lib/format";
import { works } from "@/lib/works/api";
import { useChanges, useDo } from "@/lib/works/hooks";
import type { Change, Site } from "@/lib/works/types";
import { CHANGE, HOW, num, paise, read, whatsapp } from "@/lib/works/words";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, InputWithUnit, Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { EmptyState } from "@/components/ui/states";
import { Load, SitePage } from "./bits";
import { Lines, type Row, complete, emptyRow, fromRows, sumOf, toRow } from "./lines";
import { customerUrl } from "./customer-link";

export function ChangesPage() {
  const user = useAuth().user;
  const edit = may(user, "changes");
  const [open, setOpen] = React.useState<{ change?: Change } | null>(null);
  return (
    <SitePage
      title="Changes and extra work"
      description="Every wish gets a price first. Work starts after the customer has said yes."
      actions={edit && <Button onClick={() => setOpen({})}><FilePlus2 /> New change</Button>}
    >
      {({ id, site }) => (
        <>
          <List id={id} site={site} edit={edit} build={edit || may(user, "site")} onEdit={(change) => setOpen({ change })} />
          {open && <Editor id={id} change={open.change} onClose={() => setOpen(null)} />}
        </>
      )}
    </SitePage>
  );
}

function List({ id, site, edit, build, onEdit }: { id: string; site: Site; edit: boolean; build: boolean; onEdit: (c?: Change) => void }) {
  const changes = useChanges(id);
  return (
    <Load q={changes}>
      {(list) =>
        !list.length ? (
          <Card><EmptyState icon={<FilePlus2 />} title="No changes yet" description="When the customer asks for something else than agreed, enter it here. They get the new cost and answer on their page." action={edit && <Button onClick={() => onEdit()}><FilePlus2 /> New change</Button>} /></Card>
        ) : (
          <ul className="space-y-4">{list.map((c) => <Item key={c.id} c={c} site={site} edit={edit} build={build} onEdit={() => onEdit(c)} />)}</ul>
        )
      }
    </Load>
  );
}

function Item({ c, site, edit, build, onEdit }: { c: Change; site: Site; edit: boolean; build: boolean; onEdit: () => void }) {
  const [answer, setAnswer] = React.useState(false);
  const [sure, setSure] = React.useState(false);
  const step = useDo((s: "send" | "back" | "start" | "done") => works.stepChange(c.id, s), {
    done: (_, s) => ({ send: "It is on the customer page now", back: "Back to a draft", start: "Work started", done: num(c.total) > 0 ? "Done. The payment is due now" : "Done" })[s],
  });
  const remove = useDo(() => works.deleteChange(c.id), { done: "Deleted" });
  const cost = c.total !== null;
  const text = `Dear ${site.customer_name || "customer"}, for ${site.name} we have worked out your wish “${c.title}”: ${formatINR(c.total, { paise: true })}${num(c.gst_pct) ? " with GST" : ""}${c.extra_days ? `, ${c.extra_days} more days` : ""}. Please look at it and answer here: ${customerUrl(site.link_key)}`;
  return (
    <li>
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="tabular text-xs text-muted-foreground">No. {c.number}</span>
              <Badge variant={CHANGE[c.status].variant}>{CHANGE[c.status].label}</Badge>
            </div>
            <h3 className="font-semibold">{c.title}</h3>
            {c.reason && <p className="whitespace-pre-line text-sm text-muted-foreground">{c.reason}</p>}
          </div>
          <div className="text-right">
            {cost && <p className="tabular text-xl font-semibold">{num(c.total) < 0 ? "−" : "+"} {formatINR(Math.abs(num(c.total)), { paise: true })}</p>}
            <p className="text-xs text-muted-foreground">{[cost && num(c.gst_pct) ? `with ${num(c.gst_pct)}% GST` : null, c.extra_days ? `${c.extra_days > 0 ? "+" : ""}${c.extra_days} days` : "no extra days"].filter(Boolean).join(" · ")}</p>
          </div>
        </div>
        <ul className="mt-3 divide-y rounded-lg border text-sm">
          {c.items.map((l, i) => (
            <li key={i} className="flex flex-wrap justify-between gap-x-4 px-3 py-2">
              <span>{l.what}</span>
              <span className="tabular text-muted-foreground">{num(l.qty)} {l.unit}{l.rate !== null && ` × ${formatINR(l.rate, { paise: true })} = `}{l.amount != null && <span className="text-foreground">{formatINR(l.amount, { paise: true })}</span>}</span>
            </li>
          ))}
        </ul>
        {c.answered_at && (
          <p className="mt-3 text-sm">
            {c.status === "declined" ? "Declined" : "Approved"} by <strong className="font-medium">{c.answered_by}</strong> {c.answered_how && HOW[c.answered_how]} on {formatDate(c.answered_at)}
            {c.recorded_by && <span className="text-muted-foreground">, entered by {c.recorded_by}</span>}
            {c.answer_note && <span className="block text-muted-foreground">“{c.answer_note}”</span>}
          </p>
        )}
        <div className="mt-4 flex flex-wrap gap-2">
          {edit && c.status === "draft" && (
            <>
              <Button size="sm" loading={step.isPending} onClick={() => step.mutate("send")}>{!step.isPending && <Send />} Send to the customer</Button>
              <Button size="sm" variant="outline" onClick={onEdit}><Pencil /> Change</Button>
            </>
          )}
          {edit && c.status === "sent" && (
            <>
              {site.customer_phone && site.link_key && <Button size="sm" asChild><a href={whatsapp(site.customer_phone, text)} target="_blank" rel="noreferrer"><MessageCircle /> Tell them on WhatsApp</a></Button>}
              <Button size="sm" variant="outline" onClick={() => setAnswer(true)}><PhoneCall /> They answered another way</Button>
            </>
          )}
          {edit && (c.status === "sent" || c.status === "declined") && <Button size="sm" variant="ghost" disabled={step.isPending} onClick={() => step.mutate("back")}><Undo2 /> Take back and change</Button>}
          {build && c.status === "approved" && <Button size="sm" loading={step.isPending} onClick={() => step.mutate("start")}>{!step.isPending && <Hammer />} Start the work</Button>}
          {build && c.status === "started" && <Button size="sm" loading={step.isPending} onClick={() => step.mutate("done")}>{!step.isPending && <CheckCheck />} Work is done</Button>}
          {edit && (c.status === "draft" || c.status === "declined") && <Button size="icon-sm" variant="ghost" aria-label="Delete" onClick={() => setSure(true)}><Trash2 /></Button>}
        </div>
        {c.status === "sent" && !site.customer_phone && <p className="mt-2 text-xs text-warning-soft-foreground">Enter the customer&apos;s phone number under Customer. Its last 4 digits confirm the answer.</p>}
      </Card>
      {answer && <Answer c={c} customer={site.customer_name} onClose={() => setAnswer(false)} />}
      <ConfirmDialog open={sure} onOpenChange={setSure} title={`Delete “${c.title}”?`} confirmLabel="Delete" destructive loading={remove.isPending} onConfirm={() => remove.mutate(undefined)} />
    </li>
  );
}

function Answer({ c, customer, onClose }: { c: Change; customer: string; onClose: () => void }) {
  const [v, setV] = React.useState({ yes: "yes", by: customer, how: "phone", note: "" });
  const save = useDo(() => works.stepChange(c.id, v.yes === "yes" ? "approve" : "decline", v), { done: "Answer entered", then: onClose });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), save.mutate(undefined))}>
          <DialogHeader>
            <DialogTitle>What did the customer say?</DialogTitle>
            <DialogDescription>Your name is kept with this entry. An answer on the customer page or on paper is the better proof.</DialogDescription>
          </DialogHeader>
          <Segmented aria-label="Answer" value={v.yes} onChange={(yes) => setV({ ...v, yes })} options={[{ value: "yes", label: "Yes, do it" }, { value: "no", label: "No" }]} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Who said it" htmlFor="an-by"><Input id="an-by" required maxLength={120} value={v.by} onChange={(e) => setV({ ...v, by: e.target.value })} /></Field>
            <Field label="How"><Segmented aria-label="How" value={v.how} onChange={(how) => setV({ ...v, how })} options={[{ value: "phone", label: "Phone" }, { value: "whatsapp", label: "WhatsApp" }, { value: "paper", label: "Paper" }]} /></Field>
          </div>
          <Field label="Note" htmlFor="an-n" optional><Textarea id="an-n" className="min-h-16" maxLength={1000} value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} /></Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={save.isPending}>Enter the answer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Editor({ id, change, onClose }: { id: string; change?: Change; onClose: () => void }) {
  const [v, setV] = React.useState({ title: change?.title ?? "", reason: change?.reason ?? "", gst: String(num(change?.gst_pct ?? 0)), days: String(change?.extra_days ?? 0) });
  const [rows, setRows] = React.useState<Row[]>(() => (change?.items.length ? change.items.map(toRow) : [emptyRow()]));
  const body = () => ({ title: v.title, reason: v.reason, items: fromRows(rows), gst_pct: read(v.gst) || 0, extra_days: Math.round(read(v.days) || 0) });
  const save = useDo(
    async (send: boolean) => {
      const at = change ? (await works.editChange(change.id, body()), change.id) : (await works.addChange(id, body())).id;
      if (send) await works.stepChange(at, "send");
    },
    { done: (_, send) => (send ? "It is on the customer page now" : "Draft saved"), then: onClose },
  );
  const amount = sumOf(rows);
  const gst = paise((amount * (read(v.gst) || 0)) / 100);
  const ready = !!v.title.trim() && complete(rows);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl">
        <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), save.mutate(true))}>
          <DialogHeader>
            <DialogTitle>{change ? "Change the draft" : "New change or extra work"}</DialogTitle>
            <DialogDescription>For work that is left out instead, enter the quantity below zero, e.g. -12.</DialogDescription>
          </DialogHeader>
          <Field label="What does the customer want?" htmlFor="ch-t"><Input id="ch-t" required autoFocus maxLength={200} placeholder="e.g. Granite instead of tiles in the kitchen" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
          <Lines project={id} rows={rows} onChange={setRows} less />
          <div className="grid gap-4 sm:grid-cols-[8rem_8rem_1fr]">
            <Field label="GST" htmlFor="ch-g"><InputWithUnit id="ch-g" unit="%" inputMode="decimal" value={v.gst} onChange={(e) => setV({ ...v, gst: e.target.value })} /></Field>
            <Field label="Extra time" htmlFor="ch-d"><InputWithUnit id="ch-d" unit="days" inputMode="text" value={v.days} onChange={(e) => setV({ ...v, days: e.target.value })} /></Field>
            <dl className="tabular ml-auto grid w-full max-w-xs grid-cols-2 gap-y-0.5 self-end text-right text-sm">
              <dt className="text-muted-foreground">Work</dt><dd>{formatINR(amount, { paise: true })}</dd>
              <dt className="text-muted-foreground">GST</dt><dd>{formatINR(gst, { paise: true })}</dd>
              <dt className="font-semibold">Customer pays</dt><dd className="font-semibold">{formatINR(amount + gst, { paise: true })}</dd>
            </dl>
          </div>
          <Field label="Note for the customer" htmlFor="ch-r" optional><Textarea id="ch-r" className="min-h-16" maxLength={1000} value={v.reason} onChange={(e) => setV({ ...v, reason: e.target.value })} /></Field>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={!ready || save.isPending} onClick={() => save.mutate(false)}>Save as a draft</Button>
            <Button type="submit" disabled={!ready} loading={save.isPending}>{!save.isPending && <Send />} Send to the customer</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
