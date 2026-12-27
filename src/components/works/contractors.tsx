"use client";
import * as React from "react";
import Link from "next/link";
import { BadgeCheck, ClipboardPlus, FileText, HandCoins, Hammer, Lock, LockOpen, Pencil, Phone, Plus, Ruler, Trash2, Undo2, Users } from "lucide-react";
import { ApiError } from "@/lib/api";
import { may, useAuth } from "@/lib/auth";
import { formatDate, formatINR, formatIndian } from "@/lib/format";
import { works } from "@/lib/works/api";
import { useDo, useOrder, useOrders, useParties } from "@/lib/works/hooks";
import type { Bill, MeasureDraft, OrderDetail, OrderItem, Party, WorkOrder } from "@/lib/works/types";
import { TRADES, num, paise, read, today } from "@/lib/works/words";
import { StatCard } from "@/components/common/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Combobox } from "@/components/ui/combobox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, InputWithUnit, Textarea } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { EmptyState } from "@/components/ui/states";
import { Load, SitePage } from "./bits";
import { Lines, type Row, complete, emptyRow, fromRows, sumOf, toRow } from "./lines";

const qty = (v: number | string | null | undefined) => formatIndian(num(v), 3).replace(/\.?0+$/, "");

export function ContractorsPage() {
  const { user } = useAuth();
  const edit = may(user, "orders");
  const [open, setOpen] = React.useState<"order" | "parties" | null>(null);
  const [order, setOrder] = React.useState<string | null>(null);
  return (
    <SitePage
      title="Contractors"
      description="Work orders, the work that was measured, and what is to be paid for it."
      actions={
        <>
          <Button variant="outline" onClick={() => setOpen("parties")}><Users /> Contractors</Button>
          {edit && <Button onClick={() => setOpen("order")}><ClipboardPlus /> New work order</Button>}
        </>
      }
    >
      {({ id }) => (
        <>
          <Orders id={id} onOpen={setOrder} edit={edit} onNew={() => setOpen("order")} />
          {open === "order" && <OrderDialog id={id} onClose={() => setOpen(null)} onDone={setOrder} />}
          {open === "parties" && <PartiesDialog edit={edit || may(user, "pay_bills")} onClose={() => setOpen(null)} />}
          <OrderSheet id={order} project={id} onClose={() => setOrder(null)} />
        </>
      )}
    </SitePage>
  );
}

function Orders({ id, edit, onOpen, onNew }: { id: string; edit: boolean; onOpen: (id: string) => void; onNew: () => void }) {
  const orders = useOrders(id);
  const cost = may(useAuth().user, "see_cost");
  return (
    <Load q={orders}>
      {(list) =>
        !list.length ? (
          <Card><EmptyState icon={<Hammer />} title="No work orders yet" description="Give a contractor the work with quantities and rates. Measure what is done, and the bill is worked out for you." action={edit && <Button onClick={onNew}><ClipboardPlus /> New work order</Button>} /></Card>
        ) : (
          <div className="space-y-6">
            {cost && (
              <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                <StatCard label="Ordered" value={formatINR(list.reduce((n, o) => n + num(o.value), 0))} sub={`${list.length} work order${list.length === 1 ? "" : "s"}`} />
                <StatCard label="Measured so far" value={formatINR(list.reduce((n, o) => n + num(o.measured), 0))} sub="value of the work done" />
                <StatCard label="Bills to pay" value={formatINR(list.reduce((n, o) => n + num(o.to_pay), 0))} sub={`${formatINR(list.reduce((n, o) => n + num(o.paid), 0))} paid`} />
                <StatCard label="Retention held" value={formatINR(list.reduce((n, o) => n + num(o.held), 0))} sub="paid out after the work is accepted" />
              </div>
            )}
            <ul className="grid gap-4 lg:grid-cols-2">
              {list.map((o) => (
                <li key={o.id}>
                  <button type="button" onClick={() => onOpen(o.id)} className="h-full w-full rounded-xl border bg-card p-5 text-left shadow-xs transition hover:border-primary/40 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block text-xs text-muted-foreground">Order {o.number} · {o.party}{o.trade && `, ${o.trade.toLowerCase()}`}</span>
                        <span className="mt-0.5 block font-semibold">{o.title}</span>
                      </span>
                      {o.status === "closed" ? <Badge variant="neutral"><Lock /> Closed</Badge> : o.unbilled > 0 ? <Badge variant="warning">Not billed yet</Badge> : <Badge variant="info">Open</Badge>}
                    </span>
                    <span className="mt-4 block"><Progress value={num(o.progress)} /></span>
                    <span className="mt-2 flex justify-between text-xs text-muted-foreground">
                      <span>{num(o.progress)}% measured</span>
                      {cost && <span className="tabular">{formatINR(o.measured)} of {formatINR(o.value)}</span>}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )
      }
    </Load>
  );
}

function OrderSheet({ id, project, onClose }: { id: string | null; project: string; onClose: () => void }) {
  const order = useOrder(id);
  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="sm:max-w-3xl" aria-describedby={undefined}>
        {order.data ? <OrderBody d={order.data} project={project} onClose={onClose} /> : <><SheetTitle className="sr-only">Work order</SheetTitle><SheetBody><Load q={order}>{() => null}</Load></SheetBody></>}
      </SheetContent>
    </Sheet>
  );
}

function OrderBody({ d, project, onClose }: { d: OrderDetail; project: string; onClose: () => void }) {
  const { user } = useAuth();
  const [edit, cost] = [may(user, "orders"), may(user, "see_cost")];
  const bills = edit || may(user, "pay_bills");
  const o = d.order;
  const open = o.status === "open";
  const [show, setShow] = React.useState<"edit" | "bill" | "delete" | null>(null);
  const status = useDo((v: boolean) => works.orderStatus(o.id, v), { done: (_, v) => (v ? "Open again" : "Order closed") });
  const release = useDo(() => works.releaseRetention(o.id), { done: "Retention bill made" });
  const remove = useDo(() => works.deleteOrder(o.id), { done: "Work order deleted", then: onClose });
  return (
    <>
      <SheetHeader>
        <SheetDescription>Order {o.number} · {o.party}{o.phone && <> · <a href={`tel:${o.phone}`} className="underline-offset-2 hover:underline">{o.phone}</a></>}</SheetDescription>
        <SheetTitle className="text-lg">{o.title}</SheetTitle>
        <div className="flex flex-wrap gap-2 pt-1">
          <Button size="sm" variant="outline" asChild><Link href={`/report/order/${o.id}`} target="_blank"><FileText /> Print</Link></Button>
          {edit && open && <Button size="sm" variant="outline" onClick={() => setShow("edit")}><Pencil /> Change</Button>}
          {edit && <Button size="sm" variant="outline" disabled={status.isPending} onClick={() => status.mutate(!open)}>{open ? <><Lock /> Close the order</> : <><LockOpen /> Open again</>}</Button>}
          {edit && open && !o.unbilled && !d.bills?.length && !d.items.some((i) => i.measures.length) && <Button size="icon-sm" variant="ghost" aria-label="Delete the order" onClick={() => setShow("delete")}><Trash2 /></Button>}
        </div>
      </SheetHeader>
      <SheetBody className="space-y-8">
        <section className="space-y-3">
          <div className="flex items-baseline justify-between">
            <h3 className="text-sm font-semibold">Work</h3>
            {(o.start_on || o.end_on) && <p className="text-xs text-muted-foreground">{o.start_on && `from ${formatDate(o.start_on)} `}{o.end_on && `until ${formatDate(o.end_on)}`}</p>}
          </div>
          {d.items.map((i) => <ItemCard key={i.id} item={i} open={open} edit={edit || may(user, "site")} />)}
          {o.terms && <p className="whitespace-pre-line text-xs text-muted-foreground">{o.terms}</p>}
        </section>
        {cost && (
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Bills</h3>
              {bills && open && <Button size="sm" disabled={!o.unbilled} title={o.unbilled ? undefined : "Everything measured is billed"} onClick={() => setShow("bill")}><Plus /> Bill the new work</Button>}
              {bills && !open && num(o.held) > 0 && <Button size="sm" loading={release.isPending} onClick={() => release.mutate(undefined)}>{!release.isPending && <Undo2 />} Release retention {formatINR(o.held, { paise: true })}</Button>}
            </div>
            {!d.bills?.length && <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">No bills yet. Measure the work first.</p>}
            {d.bills?.map((b) => <BillCard key={b.id} b={b} order={o} mayPay={may(user, "pay_bills")} mayDrop={bills} />)}
          </section>
        )}
      </SheetBody>
      {show === "edit" && <OrderDialog id={project} detail={d} onClose={() => setShow(null)} />}
      {show === "bill" && <BillDialog d={d} onClose={() => setShow(null)} />}
      <ConfirmDialog open={show === "delete"} onOpenChange={(v) => !v && setShow(null)} title={`Delete “${o.title}”?`} confirmLabel="Delete" destructive loading={remove.isPending} onConfirm={() => remove.mutate(undefined)} />
    </>
  );
}

function ItemCard({ item, open, edit }: { item: OrderItem; open: boolean; edit: boolean }) {
  const [add, setAdd] = React.useState(false);
  const remove = useDo((m: string) => works.deleteMeasure(m), { done: "Deleted" });
  const done = num(item.done);
  const over = done > num(item.qty);
  return (
    <div className="rounded-xl border">
      <div className="space-y-2 p-4">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm font-medium">{item.what}</p>
          {item.rate !== undefined && <p className="tabular shrink-0 text-xs text-muted-foreground">{formatINR(item.rate, { paise: true })} / {item.unit}</p>}
        </div>
        <div className="flex items-center gap-3">
          <Progress value={(100 * done) / num(item.qty)} />
          <span className="tabular shrink-0 text-xs"><strong className={over ? "font-semibold text-danger" : "font-semibold"}>{qty(done)}</strong> of {qty(item.qty)} {item.unit}</span>
          {edit && open && <Button size="xs" variant="soft" onClick={() => setAdd(true)}><Ruler /> Measure</Button>}
        </div>
      </div>
      {item.measures.length > 0 && (
        <ul className="divide-y border-t text-xs">
          {item.measures.map((m) => {
            const sizes = [m.nos, m.length, m.breadth, m.height].filter((x) => x !== null).map(qty).join(" × ");
            return (
              <li key={m.id} className="flex items-center gap-3 px-4 py-2">
                <span className="w-20 shrink-0 text-muted-foreground">{formatDate(m.on_date)}</span>
                <span className="min-w-0 flex-1 truncate">{m.place || "–"} <span className="text-muted-foreground">{sizes && `(${sizes})`} · {m.by_name}</span></span>
                <span className="tabular font-medium">{qty(m.qty)} {item.unit}</span>
                {m.bill_id ? <Badge variant="neutral">Billed</Badge> : edit && open ? <Button size="icon-xs" variant="ghost" aria-label="Delete this measurement" disabled={remove.isPending} onClick={() => remove.mutate(m.id)}><Trash2 /></Button> : null}
              </li>
            );
          })}
        </ul>
      )}
      {add && <MeasureDialog item={item} onClose={() => setAdd(false)} />}
    </div>
  );
}

function MeasureDialog({ item, onClose }: { item: OrderItem; onClose: () => void }) {
  const [v, setV] = React.useState({ place: "", nos: "", length: "", breadth: "", height: "", qty: "", on_date: today() });
  const [more, setMore] = React.useState<string | null>(null);
  const sizes = [v.nos, v.length, v.breadth, v.height].map(read).filter((x) => !Number.isNaN(x));
  const result = sizes.length ? sizes.reduce((a, b) => a * b, 1) : read(v.qty);
  const save = useDo(
    (yes: boolean) => {
      const n = (s: string) => (Number.isNaN(read(s)) ? undefined : read(s));
      const b: MeasureDraft = { place: v.place, on_date: v.on_date, more: yes, ...(sizes.length ? { nos: n(v.nos), length: n(v.length), breadth: n(v.breadth), height: n(v.height) } : { qty: n(v.qty) }) };
      return works.measure(item.id, b);
    },
    { done: (r) => `${qty(r.qty)} ${item.unit} entered`, then: onClose, failed: (e) => (e instanceof ApiError && e.code === "more_than_ordered" ? (setMore(e.message), true) : false) },
  );
  const box = (k: "nos" | "length" | "breadth" | "height", label: string, unit: string) => (
    <Field label={label} htmlFor={`ms-${k}`}><InputWithUnit id={`ms-${k}`} unit={unit} inputMode="decimal" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} className="[&_input]:pr-8" /></Field>
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), e.stopPropagation(), save.mutate(false))}>
          <DialogHeader>
            <DialogTitle>Measure the work</DialogTitle>
            <DialogDescription>{item.what}. {qty(num(item.qty) - num(item.done))} {item.unit} are left of the order.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Where" htmlFor="ms-p"><Input id="ms-p" autoFocus maxLength={200} placeholder="e.g. Bedroom 1, north wall" value={v.place} onChange={(e) => setV({ ...v, place: e.target.value })} /></Field>
            <Field label="Measured on" htmlFor="ms-d"><Input id="ms-d" type="date" required max={today()} value={v.on_date} onChange={(e) => setV({ ...v, on_date: e.target.value })} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">{box("nos", "Number", "")}{box("length", "Length", "m")}{box("breadth", "Breadth", "m")}{box("height", "Height", "m")}</div>
          <Field label="Or the quantity itself" htmlFor="ms-q" hint="Below zero corrects an earlier measurement."><InputWithUnit id="ms-q" unit={item.unit} inputMode="text" disabled={sizes.length > 0} value={v.qty} onChange={(e) => setV({ ...v, qty: e.target.value })} /></Field>
          <DialogFooter className="items-center">
            {Number.isFinite(result) && <p className="tabular mr-auto text-sm">= <strong>{qty(result)} {item.unit}</strong></p>}
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={!result} loading={save.isPending && !more}>Enter it</Button>
          </DialogFooter>
        </form>
        <ConfirmDialog open={!!more} onOpenChange={(o) => !o && setMore(null)} title="More than was ordered" description={`${more} It will also be billed. Is that agreed?`} confirmLabel="Yes, enter it" loading={save.isPending} onConfirm={() => save.mutate(true)} />
      </DialogContent>
    </Dialog>
  );
}

const STATE = { made: { label: "To approve", variant: "warning" }, approved: { label: "To pay", variant: "info" }, paid: { label: "Paid", variant: "success" } } as const;

function BillCard({ b, order, mayPay, mayDrop }: { b: Bill; order: WorkOrder; mayPay: boolean; mayDrop: boolean }) {
  const [pay, setPay] = React.useState(false);
  const approve = useDo(() => works.stepBill(b.id, "approve"), { done: "Bill approved" });
  const drop = useDo(() => works.deleteBill(b.id), { done: "Bill deleted. The measurements are free again" });
  return (
    <div className="rounded-xl border p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">{b.kind === "retention" ? "Retention paid out" : `Bill ${b.number}`} <span className="font-normal text-muted-foreground">· {formatDate(b.created_at)}</span></p>
        <Badge variant={STATE[b.status].variant}>{STATE[b.status].label}</Badge>
      </div>
      {b.kind === "work" && <BillSums b={b} />}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t pt-3">
        <p className="tabular text-base font-semibold">{formatINR(b.net, { paise: true })}</p>
        <div className="flex flex-wrap items-center gap-2">
          {b.status === "paid" && <span className="text-xs text-muted-foreground">Paid {formatDate(b.paid_on)}{b.reference && ` · ${b.reference}`}</span>}
          <Button size="xs" variant="ghost" asChild><Link href={`/report/order/${order.id}?bill=${b.id}`} target="_blank"><FileText /> Print</Link></Button>
          {b.status === "made" && mayDrop && <Button size="xs" variant="ghost" disabled={drop.isPending} onClick={() => drop.mutate(undefined)}><Trash2 /> Delete</Button>}
          {b.status === "made" && mayPay && <Button size="xs" loading={approve.isPending} onClick={() => approve.mutate(undefined)}><BadgeCheck /> Approve</Button>}
          {b.status === "approved" && mayPay && <Button size="xs" onClick={() => setPay(true)}><HandCoins /> Enter payment</Button>}
        </div>
      </div>
      {b.status !== "paid" && !mayPay && <p className="mt-2 text-xs text-muted-foreground">Accounts or an admin {b.status === "made" ? "approves" : "pays"} it.</p>}
      {pay && <PayDialog b={b} to={order.party} onClose={() => setPay(false)} />}
    </div>
  );
}

export function BillSums({ b }: { b: Pick<Bill, "gross" | "gst" | "retention" | "tds" | "other" | "other_note"> }) {
  const rows: [string, number][] = [["Work", num(b.gross)], ["GST", num(b.gst)], ["Retention held back", -num(b.retention)], ["TDS", -num(b.tds)], [b.other_note || "Other deduction", -num(b.other)]];
  return (
    <dl className="tabular mt-2 grid grid-cols-[1fr_auto] gap-y-0.5 text-[13px] text-muted-foreground">
      {rows.filter(([, v]) => v).map(([k, v]) => <React.Fragment key={k}><dt>{k}</dt><dd className="text-right">{v < 0 ? "− " : ""}{formatINR(Math.abs(v), { paise: true })}</dd></React.Fragment>)}
    </dl>
  );
}

function PayDialog({ b, to, onClose }: { b: Bill; to: string; onClose: () => void }) {
  const [v, setV] = React.useState({ paid_on: today(), reference: "" });
  const save = useDo(() => works.stepBill(b.id, "pay", v), { done: "Payment entered", then: onClose });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), e.stopPropagation(), save.mutate(undefined))}>
          <DialogHeader>
            <DialogTitle>{formatINR(b.net, { paise: true })} to {to}</DialogTitle>
            <DialogDescription>Pay from your bank first, then enter it here. This app does not move money.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Paid on" htmlFor="bp-d"><Input id="bp-d" type="date" required max={today()} value={v.paid_on} onChange={(e) => setV({ ...v, paid_on: e.target.value })} /></Field>
            <Field label="Reference" htmlFor="bp-r" optional><Input id="bp-r" maxLength={100} placeholder="UTR or cheque number" value={v.reference} onChange={(e) => setV({ ...v, reference: e.target.value })} /></Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={save.isPending}>Enter the payment</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function BillDialog({ d, onClose }: { d: OrderDetail; onClose: () => void }) {
  const [other, setOther] = React.useState("");
  const [note, setNote] = React.useState("");
  const o = d.order;
  const lines = d.items.map((i) => ({ i, q: i.measures.filter((m) => !m.bill_id).reduce((n, m) => n + num(m.qty), 0) })).filter((l) => l.q);
  const gross = lines.reduce((n, l) => n + paise(l.q * num(l.i.rate)), 0);
  const part = (p: number | string | undefined) => paise((gross * num(p)) / 100);
  const less = read(other) || 0;
  const net = gross + part(o.gst_pct) - part(o.retention_pct) - part(o.tds_pct) - less;
  const save = useDo(() => works.bill(o.id, less, note), { done: "Bill made", then: onClose });
  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent>
        <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), save.mutate(undefined))}>
          <DialogHeader>
            <DialogTitle>Bill for {o.party}</DialogTitle>
            <DialogDescription>Everything measured and not billed yet.</DialogDescription>
          </DialogHeader>
          <ul className="divide-y rounded-lg border text-sm">
            {lines.map((l) => <li key={l.i.id} className="flex justify-between gap-4 px-3 py-2"><span>{l.i.what}</span><span className="tabular shrink-0 text-muted-foreground">{qty(l.q)} {l.i.unit} = <span className="text-foreground">{formatINR(paise(l.q * num(l.i.rate)), { paise: true })}</span></span></li>)}
          </ul>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Other deduction" htmlFor="bl-o" optional><InputWithUnit id="bl-o" prefix="₹" unit="" inputMode="decimal" value={other} onChange={(e) => setOther(e.target.value)} /></Field>
            <Field label="What for" htmlFor="bl-n"><Input id="bl-n" maxLength={300} required={less > 0} placeholder="e.g. advance, cement given" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          </div>
          <BillSums b={{ gross, gst: part(o.gst_pct), retention: part(o.retention_pct), tds: part(o.tds_pct), other: less, other_note: note }} />
          <DialogFooter className="items-center">
            <p className="tabular mr-auto text-lg font-semibold">{formatINR(net, { paise: true })}</p>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={net < 0 || gross <= 0} loading={save.isPending}>Make the bill</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function OrderDialog({ id, detail, onClose, onDone }: { id: string; detail?: OrderDetail; onClose: () => void; onDone?: (order: string) => void }) {
  const o = detail?.order;
  const parties = useParties();
  const [v, setV] = React.useState({
    party_id: o?.party_id ?? "", title: o?.title ?? "", start_on: o?.start_on ?? "", end_on: o?.end_on ?? "",
    retention: String(num(o?.retention_pct ?? 5)), tds: String(num(o?.tds_pct ?? 1)), gst: String(num(o?.gst_pct ?? 0)), terms: o?.terms ?? "",
  });
  const [rows, setRows] = React.useState<Row[]>(() => detail?.items.map(toRow) ?? [emptyRow()]);
  const [person, setPerson] = React.useState<string | null>(null);
  const save = useDo(
    async () => {
      const b = { party_id: v.party_id, title: v.title, start_on: v.start_on || null, end_on: v.end_on || null, retention_pct: read(v.retention) || 0, tds_pct: read(v.tds) || 0, gst_pct: read(v.gst) || 0, terms: v.terms, items: fromRows(rows) };
      return o ? (await works.changeOrder(o.id, b), o.id) : (await works.addOrder(id, b)).id;
    },
    { done: o ? "Work order saved" : "Work order made", then: (order) => (onClose(), onDone?.(order)) },
  );
  const pct = (k: "retention" | "tds" | "gst", label: string, hint: string) => <Field label={label} htmlFor={`od-${k}`} hint={hint}><InputWithUnit id={`od-${k}`} unit="%" inputMode="decimal" value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></Field>;
  return (
    <Dialog open onOpenChange={(x) => !x && onClose()}>
      <DialogContent className="max-w-4xl">
        <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), save.mutate(undefined))}>
          <DialogHeader>
            <DialogTitle>{o ? `Work order ${o.number}` : "New work order"}</DialogTitle>
            <DialogDescription>Pick the work from the BOQ, or type your own. The rate filled in comes from your estimate and includes material; enter what you agreed.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Contractor" htmlFor="od-p">
              <Combobox id="od-p" value={v.party_id} items={(parties.data ?? []).map((p) => ({ value: p.id, label: p.name, hint: p.trade }))} placeholder="Choose or add one" searchPlaceholder="Name" allowCustom customLabel={(q) => `Add “${q}”`} emptyText="Type a name to add it" onChange={(p) => (parties.data?.some((x) => x.id === p) ? setV({ ...v, party_id: p }) : setPerson(p))} />
            </Field>
            <Field label="What the order is for" htmlFor="od-t"><Input id="od-t" required maxLength={200} placeholder="e.g. Brickwork, ground floor" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
          </div>
          <Lines project={id} rows={rows} onChange={setRows} />
          <p className="tabular text-right text-sm">Order value <strong className="ml-2 text-base">{formatINR(sumOf(rows), { paise: true })}</strong></p>
          <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {pct("retention", "Retention", "held until accepted")}
            {pct("tds", "TDS", "ask your accountant")}
            {pct("gst", "GST", "0 if not registered")}
            <Field label="Start" htmlFor="od-s"><Input id="od-s" type="date" value={v.start_on} onChange={(e) => setV({ ...v, start_on: e.target.value })} /></Field>
            <Field label="Finish" htmlFor="od-e"><Input id="od-e" type="date" min={v.start_on} value={v.end_on} onChange={(e) => setV({ ...v, end_on: e.target.value })} /></Field>
          </div>
          <Field label="Terms" htmlFor="od-c" optional><Textarea id="od-c" className="min-h-16" maxLength={4000} placeholder="e.g. material from the company, scaffolding by the contractor, payment every two weeks" value={v.terms} onChange={(e) => setV({ ...v, terms: e.target.value })} /></Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={!v.party_id || !v.title.trim() || !complete(rows)} loading={save.isPending}>{o ? "Save" : "Make the order"}</Button>
          </DialogFooter>
        </form>
        {person !== null && <PartyDialog name={person} onClose={() => setPerson(null)} onDone={(p) => setV((x) => ({ ...x, party_id: p }))} />}
      </DialogContent>
    </Dialog>
  );
}

function PartyDialog({ party, name = "", onClose, onDone }: { party?: Party; name?: string; onClose: () => void; onDone?: (id: string) => void }) {
  const [v, setV] = React.useState({ name: party?.name ?? name, trade: party?.trade ?? "", phone: party?.phone ?? "", pan: party?.pan ?? "", gstin: party?.gstin ?? "" });
  const save = useDo(async () => (party ? (await works.changeParty(party.id, v), party.id) : (await works.addParty(v)).id), { done: party ? "Saved" : "Contractor added", then: (p) => (onDone?.(p), onClose()) });
  const text = (k: keyof typeof v, label: string, props: React.ComponentProps<typeof Input> = {}) => <Field label={label} htmlFor={`pt-${k}`} optional={k !== "name"}><Input id={`pt-${k}`} value={v[k]} onChange={(e) => setV({ ...v, [k]: e.target.value })} {...props} /></Field>;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), e.stopPropagation(), save.mutate(undefined))}>
          <DialogHeader><DialogTitle>{party ? "Contractor" : "Add a contractor"}</DialogTitle><DialogDescription>Kept for all your projects.</DialogDescription></DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            {text("name", "Name", { required: true, maxLength: 120 })}
            <Field label="Trade" htmlFor="pt-trade" optional><Combobox id="pt-trade" value={v.trade} items={TRADES.map((t) => ({ value: t, label: t }))} allowCustom placeholder="Choose or type" onChange={(trade) => setV({ ...v, trade })} /></Field>
            {text("phone", "Phone", { type: "tel", maxLength: 30 })}
            {text("pan", "PAN", { maxLength: 10, className: "uppercase" })}
            {text("gstin", "GSTIN", { maxLength: 15, className: "uppercase" })}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={!v.name.trim()} loading={save.isPending}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PartiesDialog({ edit, onClose }: { edit: boolean; onClose: () => void }) {
  const parties = useParties();
  const [open, setOpen] = React.useState<{ party?: Party } | null>(null);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader><DialogTitle>Your contractors</DialogTitle><DialogDescription>The same list for every project.</DialogDescription></DialogHeader>
        <Load q={parties}>
          {(list) => (
            <ul className="max-h-[50vh] divide-y overflow-y-auto rounded-lg border text-sm">
              {!list.length && <li className="p-4 text-center text-muted-foreground">Nobody yet</li>}
              {list.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-3 py-2.5">
                  <span className="min-w-0 flex-1"><span className="block truncate font-medium">{p.name}</span><span className="block text-xs text-muted-foreground">{[p.trade, p.orders ? `${p.orders} open order${p.orders === 1 ? "" : "s"}` : ""].filter(Boolean).join(" · ") || "–"}</span></span>
                  {p.phone && <Button size="icon-xs" variant="ghost" asChild><a href={`tel:${p.phone}`} aria-label={`Call ${p.name}`}><Phone /></a></Button>}
                  {edit && <Button size="icon-xs" variant="ghost" aria-label={`Change ${p.name}`} onClick={() => setOpen({ party: p })}><Pencil /></Button>}
                </li>
              ))}
            </ul>
          )}
        </Load>
        {edit && <DialogFooter><Button onClick={() => setOpen({})}><Plus /> Add a contractor</Button></DialogFooter>}
        {open && <PartyDialog party={open.party} onClose={() => setOpen(null)} />}
      </DialogContent>
    </Dialog>
  );
}
