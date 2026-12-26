"use client";
import * as React from "react";
import { BellRing, CalendarClock, HandCoins, IndianRupee, ListPlus, MessageCircle, Pencil, Percent, Plus, Receipt as ReceiptIcon, Trash2, Wallet } from "lucide-react";
import { may, useAuth } from "@/lib/auth";
import { formatDate, formatINR } from "@/lib/format";
import { works } from "@/lib/works/api";
import { useDo, usePayments } from "@/lib/works/hooks";
import type { Money, Payment, Receipt, Site, Stage } from "@/lib/works/types";
import { METHODS, PAY, USUAL_PLAN, num, paise, read, today, whatsapp } from "@/lib/works/words";
import { useProject } from "@/hooks/queries";
import { StatCard } from "@/components/common/stat-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, InputWithUnit } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { EmptyState } from "@/components/ui/states";
import { TBody, TD, TH, THead, TR, Table, TableContainer } from "@/components/ui/table";
import { Load, SitePage, Tick } from "./bits";

type Open = { what: "plan" } | { what: "receive"; payment?: Payment } | { what: "payment"; payment?: Payment } | null;

export function PaymentsPage() {
  const edit = may(useAuth().user, "payments");
  const [open, setOpen] = React.useState<Open>(null);
  return (
    <SitePage
      title="Customer payments"
      description="What was agreed, what has come in and what is due."
      actions={edit && <Button onClick={() => setOpen({ what: "receive" })}><HandCoins /> Money received</Button>}
    >
      {({ id, site, stages }) => <Body id={id} site={site} stages={stages} edit={edit} open={open} setOpen={setOpen} />}
    </SitePage>
  );
}

function Body({ id, site, stages, edit, open, setOpen }: { id: string; site: Site; stages: Stage[]; edit: boolean; open: Open; setOpen: (o: Open) => void }) {
  const money = usePayments(id);
  const [gone, setGone] = React.useState<{ payment?: Payment; receipt?: Receipt } | null>(null);
  const remove = useDo((g: { payment?: Payment; receipt?: Receipt }) => (g.payment ? works.deletePayment(g.payment.id) : works.deleteReceipt(g.receipt!.id)), { done: "Deleted", then: () => setGone(null) });
  return (
    <Load q={money}>
      {(m) => {
        const untouched = !m.receipts.some((r) => !m.payments.find((p) => p.id === r.payment_id)?.change_id);
        const waiting = m.payments.filter((p) => p.state === "due" || p.state === "late");
        const remind = `Dear ${site.customer_name || "customer"}, a friendly reminder for ${site.name}: ${waiting.map((p) => `${p.title} ${formatINR(num(p.amount) - num(p.received), { paise: true })}`).join(", ")}. In all ${formatINR(m.due, { paise: true })} is due.${site.pay_note ? ` ${site.pay_note}` : ""} Thank you${site.company ? `, ${site.company}` : ""}`;
        return (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard label="Agreed" icon={<IndianRupee />} value={formatINR(m.total)} sub="with approved extra work and GST" />
              <StatCard label="Received" icon={<Wallet />} value={formatINR(m.received)} sub={num(m.total) > 0 ? `${Math.round((100 * num(m.received)) / num(m.total))}% of the total` : "nothing yet"} />
              <StatCard label="Due now" icon={<CalendarClock />} value={formatINR(m.due)} sub={waiting.length ? `${waiting.length} payment${waiting.length === 1 ? "" : "s"} open` : "nothing is due"} />
            </div>
            <Card className="overflow-hidden">
              <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
                <CardTitle>Payment plan</CardTitle>
                <div className="flex flex-wrap gap-2">
                  {num(m.due) > 0 && site.customer_phone && (
                    <Button size="sm" variant="outline" asChild><a href={whatsapp(site.customer_phone, remind)} target="_blank" rel="noreferrer"><MessageCircle /> Remind on WhatsApp</a></Button>
                  )}
                  {edit && m.payments.length > 0 && <Button size="sm" variant="outline" onClick={() => setOpen({ what: "payment" })}><Plus /> Add a payment</Button>}
                  {edit && m.payments.length > 0 && untouched && <Button size="sm" variant="outline" onClick={() => setOpen({ what: "plan" })}><Percent /> New plan</Button>}
                </div>
              </CardHeader>
              {!m.payments.length ? (
                <EmptyState icon={<ListPlus />} title="No payment plan yet" description="Enter the agreed price once. It is spread over the stages, and each part becomes due by itself when its stage is finished." action={edit && <Button onClick={() => setOpen({ what: "plan" })}><Percent /> Make the payment plan</Button>} />
              ) : (
                <TableContainer className="border-t">
                  <Table>
                    <THead><tr><TH>Payment</TH><TH>When</TH><TH numeric>Amount</TH><TH numeric>Received</TH><TH>State</TH>{edit && <TH numeric><span className="sr-only">Actions</span></TH>}</tr></THead>
                    <TBody>
                      {m.payments.map((p) => (
                        <TR key={p.id}>
                          <TD className="font-medium">{p.title}</TD>
                          <TD className="text-muted-foreground">{p.due_on ? `on ${formatDate(p.due_on)}` : p.stage ? `when “${p.stage}” is finished` : p.change_id ? "when the extra work is done" : p.asked_on ? `asked ${formatDate(p.asked_on)}` : "not set"}</TD>
                          <TD numeric>{formatINR(p.amount, { paise: true })}</TD>
                          <TD numeric className="text-muted-foreground">{num(p.received) ? formatINR(p.received, { paise: true }) : "–"}</TD>
                          <TD><Badge variant={PAY[p.state].variant}>{PAY[p.state].label}</Badge></TD>
                          {edit && (
                            <TD numeric>
                              <span className="flex justify-end gap-1">
                                {p.state !== "paid" && p.state !== "credit" && <Button size="xs" variant="soft" onClick={() => setOpen({ what: "receive", payment: p })}><HandCoins /> Received</Button>}
                                <Button size="icon-xs" variant="ghost" aria-label={`Change ${p.title}`} onClick={() => setOpen({ what: "payment", payment: p })}><Pencil /></Button>
                                <Button size="icon-xs" variant="ghost" aria-label={`Delete ${p.title}`} disabled={!!p.change_id || num(p.received) > 0} onClick={() => setGone({ payment: p })}><Trash2 /></Button>
                              </span>
                            </TD>
                          )}
                        </TR>
                      ))}
                    </TBody>
                  </Table>
                </TableContainer>
              )}
            </Card>
            {m.receipts.length > 0 && (
              <Card className="overflow-hidden">
                <CardHeader><CardTitle>Money received</CardTitle></CardHeader>
                <TableContainer className="border-t">
                  <Table>
                    <THead><tr><TH>Date</TH><TH>For</TH><TH>How</TH><TH>Entered by</TH><TH numeric>Amount</TH>{edit && <TH numeric><span className="sr-only">Actions</span></TH>}</tr></THead>
                    <TBody>
                      {m.receipts.map((r) => (
                        <TR key={r.id}>
                          <TD>{formatDate(r.paid_on)}</TD>
                          <TD>{r.title}</TD>
                          <TD className="text-muted-foreground">{r.method}{r.reference && ` · ${r.reference}`}</TD>
                          <TD className="text-muted-foreground">{r.by_name}</TD>
                          <TD numeric className="font-medium">{formatINR(r.amount, { paise: true })}</TD>
                          {edit && <TD numeric><Button size="icon-xs" variant="ghost" aria-label="Delete this entry" onClick={() => setGone({ receipt: r })}><Trash2 /></Button></TD>}
                        </TR>
                      ))}
                    </TBody>
                  </Table>
                </TableContainer>
              </Card>
            )}
            {open?.what === "plan" && <PlanDialog id={id} stages={stages} onClose={() => setOpen(null)} />}
            {open?.what === "receive" && <ReceiveDialog id={id} money={m} payment={open.payment} onClose={() => setOpen(null)} />}
            {open?.what === "payment" && <PaymentDialog id={id} stages={stages} payment={open.payment} onClose={() => setOpen(null)} />}
            <ConfirmDialog open={!!gone} onOpenChange={(o) => !o && setGone(null)} title={gone?.receipt ? "Delete this received money?" : `Delete “${gone?.payment?.title}”?`} description={gone?.receipt ? "Only for entries made by mistake. The payment becomes open again, and the deletion is kept in the log." : "It disappears from the plan and from the customer page."} confirmLabel="Delete" destructive loading={remove.isPending} onConfirm={() => gone && remove.mutate(gone)} />
          </div>
        );
      }}
    </Load>
  );
}

function PlanDialog({ id, stages, onClose }: { id: string; stages: Stage[]; onClose: () => void }) {
  const estimate = useProject(id).data?.latest_estimate;
  const [total, setTotal] = React.useState(() => (estimate ? String(Math.round(Number(estimate.grand_total))) : ""));
  const [rows, setRows] = React.useState(() =>
    USUAL_PLAN.map((p) => ({ key: p.title, title: p.title, percent: String(p.percent), stage_id: stages.find((s) => s.name === p.stage)?.id ?? null })),
  );
  const save = useDo(() => works.plan(id, read(total), rows.map((r) => ({ title: r.title, percent: read(r.percent), stage_id: r.stage_id }))), { done: "Payment plan saved", then: onClose });
  const sum = Math.round(rows.reduce((n, r) => n + (read(r.percent) || 0), 0) * 100) / 100;
  const set = (i: number, p: Partial<(typeof rows)[number]>) => setRows(rows.map((r, k) => (k === i ? { ...r, ...p } : r)));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl">
        <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), save.mutate(undefined))}>
          <DialogHeader>
            <DialogTitle>Payment plan</DialogTitle>
            <DialogDescription>A usual split is filled in. Change it to what you agreed; a part becomes due when its stage is finished.</DialogDescription>
          </DialogHeader>
          <Field label="Agreed price, with GST" htmlFor="pl-total" hint={estimate ? "Filled in from your latest estimate, which is your cost. Enter the price in the agreement." : undefined}>
            <InputWithUnit id="pl-total" prefix="₹" unit="" inputMode="decimal" required autoFocus value={total} onChange={(e) => setTotal(e.target.value)} />
          </Field>
          <ul className="space-y-2">
            {rows.map((r, i) => (
              <li key={r.key} className="grid grid-cols-[1fr_auto] items-center gap-2 rounded-lg border p-2 sm:grid-cols-[1fr_12rem_6rem_8rem_auto] sm:border-0 sm:p-0">
                <Input aria-label="Name" required maxLength={150} value={r.title} onChange={(e) => set(i, { title: e.target.value })} />
                <div className="max-sm:order-3 max-sm:col-span-2"><Select value={r.stage_id} onChange={(s) => set(i, { stage_id: s })} allowNone noneLabel="No stage" placeholder="No stage" options={stages.map((s) => ({ value: s.id, label: s.name }))} /></div>
                <InputWithUnit aria-label={`Share of ${r.title}`} unit="%" inputMode="decimal" required value={r.percent} onChange={(e) => set(i, { percent: e.target.value })} className="max-sm:order-4" />
                <span className="tabular text-right text-sm text-muted-foreground max-sm:order-5">{formatINR(((read(total) || 0) * (read(r.percent) || 0)) / 100)}</span>
                <Button type="button" size="icon-xs" variant="ghost" aria-label={`Remove ${r.title}`} onClick={() => setRows(rows.filter((_, k) => k !== i))} className="max-sm:order-2"><Trash2 /></Button>
              </li>
            ))}
          </ul>
          <div className="flex items-center justify-between text-sm">
            <Button type="button" size="sm" variant="outline" onClick={() => setRows([...rows, { key: crypto.randomUUID(), title: "", percent: String(Math.max(0, 100 - sum)), stage_id: null }])}><Plus /> Add a part</Button>
            <span className={sum === 100 ? "font-medium text-success" : "font-medium text-danger"}>{sum}%{sum !== 100 && " – must be 100%"}</span>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={sum !== 100 || !(read(total) > 0)} loading={save.isPending}>Save the plan</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ReceiveDialog({ id, money, payment, onClose }: { id: string; money: Money; payment?: Payment; onClose: () => void }) {
  const open = money.payments.filter((p) => num(p.amount) > num(p.received));
  const left = (p?: Payment) => (p ? paise(num(p.amount) - num(p.received)) : num(money.due));
  const [v, setV] = React.useState({ payment_id: payment?.id ?? null, amount: left(payment) > 0 ? String(left(payment)) : "", paid_on: today(), method: METHODS[0], reference: "" });
  const save = useDo(() => works.receive(id, { ...v, amount: read(v.amount) }), { done: "Entered", then: onClose });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), save.mutate(undefined))}>
          <DialogHeader>
            <DialogTitle>Money received</DialogTitle>
            <DialogDescription>Enter it once it is in your account. The customer sees it on their page.</DialogDescription>
          </DialogHeader>
          {!open.length ? <p className="text-sm">Nothing is open. Make the payment plan or add a payment first.</p> : (
            <>
              <Field label="For" htmlFor="rc-for">
                <Select id="rc-for" value={v.payment_id} allowNone noneLabel="The oldest open payments" placeholder="The oldest open payments" onChange={(p) => setV({ ...v, payment_id: p, amount: String(left(open.find((o) => o.id === p)) || "") })} options={open.map((p) => ({ value: p.id, label: `${p.title} · ${formatINR(left(p))} open` }))} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Amount" htmlFor="rc-am"><InputWithUnit id="rc-am" prefix="₹" unit="" inputMode="decimal" required autoFocus value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} /></Field>
                <Field label="Received on" htmlFor="rc-on"><Input id="rc-on" type="date" required max={today()} value={v.paid_on} onChange={(e) => setV({ ...v, paid_on: e.target.value })} /></Field>
                <Field label="How" htmlFor="rc-how"><Select id="rc-how" value={v.method} onChange={(m) => m && setV({ ...v, method: m })} options={METHODS.map((m) => ({ value: m, label: m }))} /></Field>
                <Field label="Reference" htmlFor="rc-ref" optional><Input id="rc-ref" maxLength={100} placeholder="UTR or cheque number" value={v.reference} onChange={(e) => setV({ ...v, reference: e.target.value })} /></Field>
              </div>
            </>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={!open.length || !(read(v.amount) > 0)} loading={save.isPending}>{!save.isPending && <ReceiptIcon />} Enter it</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PaymentDialog({ id, stages, payment, onClose }: { id: string; stages: Stage[]; payment?: Payment; onClose: () => void }) {
  const [v, setV] = React.useState({ title: payment?.title ?? "", amount: payment ? String(num(payment.amount)) : "", stage_id: payment?.stage_id ?? null, due_on: payment?.due_on ?? "", ask: !!payment?.asked_on });
  const body = () => ({ title: v.title, amount: read(v.amount), stage_id: v.stage_id, due_on: v.due_on || null });
  const save = useDo(() => (payment ? works.changePayment(payment.id, { ...body(), ask: v.ask }) : works.addPayment(id, body())), { done: "Saved", then: onClose });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), save.mutate(undefined))}>
          <DialogHeader>
            <DialogTitle>{payment ? "Change the payment" : "Add a payment"}</DialogTitle>
            <DialogDescription>Below zero is a credit for the customer, e.g. a discount.</DialogDescription>
          </DialogHeader>
          <Field label="Name" htmlFor="pm-t"><Input id="pm-t" required autoFocus maxLength={150} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Amount, with GST" htmlFor="pm-a" hint={payment?.change_id ? "Approved by the customer, so it stays." : undefined}><InputWithUnit id="pm-a" prefix="₹" unit="" inputMode="text" required disabled={!!payment?.change_id} value={v.amount} onChange={(e) => setV({ ...v, amount: e.target.value })} /></Field>
            <Field label="Due on" htmlFor="pm-d" optional><Input id="pm-d" type="date" value={v.due_on} onChange={(e) => setV({ ...v, due_on: e.target.value })} /></Field>
          </div>
          <Field label="Due when this stage is finished" htmlFor="pm-s" optional><Select id="pm-s" value={v.stage_id} allowNone noneLabel="No stage" placeholder="No stage" onChange={(s) => setV({ ...v, stage_id: s })} options={stages.map((s) => ({ value: s.id, label: s.name }))} /></Field>
          {payment && <Tick checked={v.ask} onChange={(ask) => setV({ ...v, ask })}><BellRing className="mr-1 inline size-3.5" /> Ask for it now</Tick>}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={!read(v.amount)} loading={save.isPending}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
