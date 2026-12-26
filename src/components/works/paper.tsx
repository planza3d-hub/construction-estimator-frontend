"use client";
// Papers to print and sign: work order, contractor bill, handover report.
import * as React from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { Loader2, Printer } from "lucide-react";
import { tokenStore } from "@/lib/api";
import { formatDate, formatINR } from "@/lib/format";
import { useProject } from "@/hooks/queries";
import { useChecks, useDefects, useDocuments, useOrder, useSite } from "@/lib/works/hooks";
import { may, useAuth } from "@/lib/auth";
import { DEFECT, num, today } from "@/lib/works/words";
import type { Bill, OrderDetail, Site } from "@/lib/works/types";
import { ErrorState } from "@/components/ui/states";

const paise = (v: Parameters<typeof formatINR>[0]) => formatINR(v, { paise: true });

function Paper({ title, number, on, company, phone, children }: { title: string; number?: string; on: string; company: string; phone: string; children: React.ReactNode }) {
  React.useEffect(() => {
    document.title = [title, number].filter(Boolean).join(" ");
  }, [title, number]);
  return (
    <div className="paper min-h-screen bg-zinc-200 text-zinc-900 print:bg-white">
      <style>{`
        @page { size: A4 portrait; margin: 14mm; @bottom-right { content: "Page " counter(page) " of " counter(pages); font: 8pt Arial, sans-serif; color: #71717a; } }
        .paper { color-scheme: light; -webkit-print-color-adjust: exact; print-color-adjust: exact; font-size: 10pt; }
        .paper .sheet { max-width: 210mm; margin: 8mm auto; background: #fff; box-shadow: 0 6px 30px rgba(0,0,0,.18); padding: 14mm; }
        .paper table { width: 100%; border-collapse: collapse; font-size: 9pt; }
        .paper th { text-align: left; font-weight: 600; border-bottom: 1.5px solid #14181c; padding: 5px 6px; }
        .paper td { padding: 5px 6px; border-bottom: 1px solid #e4e4e7; vertical-align: top; }
        .paper tr, .paper .keep { break-inside: avoid; } .paper thead { display: table-header-group; }
        .paper .num { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
        .paper h2 { font-size: 11.5pt; font-weight: 650; margin: 8mm 0 2.5mm; break-after: avoid; }
        @media (max-width: 640px) { .paper .sheet { padding: 6mm; margin: 0; } }
        @media print { .paper .sheet { margin: 0; padding: 0; max-width: none; box-shadow: none; } .paper .noprint { display: none; } }
      `}</style>
      <div className="noprint sticky top-0 z-10 flex justify-end border-b bg-white/90 px-6 py-3 backdrop-blur"><button type="button" onClick={() => window.print()} className="flex items-center gap-2 rounded-md bg-[#f7ce51] px-4 py-2 text-sm font-semibold text-[#14181c]"><Printer className="size-4" /> Print or save as PDF</button></div>
      <div className="sheet">
        <header className="flex items-start justify-between gap-6 border-b-4 border-[#f7ce51] pb-4">
          <div><p className="text-[14pt] font-bold">{company || "Company name"}</p>{phone && <p className="text-zinc-500">{phone}</p>}</div>
          <div className="text-right"><h1 className="text-[14pt] font-bold">{title}</h1><p className="text-zinc-500">{[number, formatDate(on)].filter(Boolean).join(" · ")}</p></div>
        </header>
        {children}
      </div>
    </div>
  );
}

function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  return <dl className="mt-5 grid grid-cols-2 gap-x-8 gap-y-2.5">{rows.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="text-[8pt] text-zinc-500">{k}</dt><dd className="font-medium">{v}</dd></div>)}</dl>;
}

function Signatures({ left, right }: { left: string; right: string }) {
  return <div className="keep mt-20 grid grid-cols-2 gap-16 text-[9pt]">{[left, right].map((s) => <div key={s} className="border-t border-zinc-400 pt-1.5">{s}<span className="block text-zinc-500">Name, date and signature</span></div>)}</div>;
}

function Gate({ errors, ready, children }: { errors: unknown[]; ready: boolean; children: () => React.ReactNode }) {
  const signedIn = React.useSyncExternalStore(() => () => {}, () => !!tokenStore.get(), () => true);
  const error = errors.find(Boolean);
  if (!signedIn) return <div className="flex min-h-screen items-center justify-center text-sm"><Link className="text-primary underline" href="/login">Sign in to open this paper</Link></div>;
  if (error) return <ErrorState error={error} className="min-h-screen" />;
  if (!ready) return <div className="flex min-h-screen items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" /> Preparing…</div>;
  return <>{children()}</>;
}

export function OrderPaper() {
  const { id } = useParams<{ id: string }>();
  const billId = useSearchParams().get("bill");
  const q = useOrder(id);
  const project = q.data?.order.project_id ?? "";
  const p = useProject(project);
  const s = useSite(project);
  const site = s.data?.started ? s.data.site : undefined;
  return (
    <Gate errors={[q.error, p.error, s.error]} ready={!!q.data && !!p.data && !!site}>
      {() => {
        const bill = billId ? q.data!.bills?.find((b) => b.id === billId) : undefined;
        if (billId && !bill) return <p className="p-10 text-center text-sm">This bill does not exist any more, or your role does not see bills.</p>;
        return bill ? <BillPaper d={q.data!} b={bill} site={site!} name={p.data!.name} /> : <Order d={q.data!} site={site!} name={p.data!.name} />;
      }}
    </Gate>
  );
}

const orderNo = (n: number) => `WO-${String(n).padStart(3, "0")}`;

function Order({ d, site, name }: { d: OrderDetail; site: Site; name: string }) {
  const o = d.order;
  const cost = o.value !== undefined;
  return (
    <Paper title="Work order" number={orderNo(o.number)} on={today()} company={site.company} phone={site.company_phone}>
      <Facts rows={[["To", <>{o.party}{o.trade && ` · ${o.trade}`}{o.phone && <span className="block font-normal text-zinc-500">{o.phone}</span>}</>], ["Site", name], ["Work", o.title], ["Time", o.start_on || o.end_on ? [o.start_on && `from ${formatDate(o.start_on)}`, o.end_on && `until ${formatDate(o.end_on)}`].filter(Boolean).join(" ") : null]]} />
      <h2>Work and rates</h2>
      <table>
        <thead><tr><th>Work</th><th className="num">Quantity</th><th>Unit</th>{cost && <><th className="num">Rate</th><th className="num">Amount</th></>}</tr></thead>
        <tbody>{d.items.map((i) => <tr key={i.id}><td>{i.what}</td><td className="num">{num(i.qty)}</td><td>{i.unit}</td>{cost && <><td className="num">{paise(i.rate)}</td><td className="num">{paise(num(i.qty) * num(i.rate))}</td></>}</tr>)}</tbody>
        {cost && <tfoot><tr><td colSpan={4} className="font-semibold">Value of the order, without GST</td><td className="num font-semibold">{paise(o.value)}</td></tr></tfoot>}
      </table>
      <h2>Conditions</h2>
      <ul className="list-disc space-y-1 pl-5">
        <li>Paid is the work that was done and measured together on site, at the rates above.</li>
        {num(o.retention_pct) > 0 && <li>{num(o.retention_pct)}% of every bill is held back and paid out after the work is accepted.</li>}
        {num(o.tds_pct) > 0 && <li>{num(o.tds_pct)}% TDS is deducted from every bill.</li>}
        {num(o.gst_pct) > 0 && <li>GST {num(o.gst_pct)}% is added.</li>}
        <li>Extra work only after a written order.</li>
      </ul>
      {o.terms && <p className="mt-3 whitespace-pre-line">{o.terms}</p>}
      <Signatures left={`For ${site.company || "the company"}`} right={`For ${o.party}`} />
    </Paper>
  );
}

function BillPaper({ d, b, site, name }: { d: OrderDetail; b: Bill; site: Site; name: string }) {
  const o = d.order;
  const sums: [string, number][] = [["Work", num(b.gross)], ["GST", num(b.gst)], ["Retention held back", -num(b.retention)], ["TDS", -num(b.tds)], [b.other_note || "Other deduction", -num(b.other)]];
  return (
    <Paper title={b.kind === "retention" ? "Release of retention" : "Contractor bill"} number={`${orderNo(o.number)} / ${b.number}`} on={b.created_at} company={site.company} phone={site.company_phone}>
      <Facts rows={[["Contractor", <>{o.party}{o.trade && ` · ${o.trade}`}</>], ["Site", name], ["Work order", `${orderNo(o.number)}, ${o.title}`], ["Status", b.status === "paid" ? `Paid ${formatDate(b.paid_on)}${b.reference ? `, ${b.reference}` : ""}` : b.status === "approved" ? `Approved by ${b.approved_by}` : "Not approved yet"]]} />
      {b.kind === "work" && (
        <>
          <h2>Measured work</h2>
          <table>
            <thead><tr><th>Work</th><th>Unit</th><th className="num">Until now</th><th className="num">This bill</th><th className="num">Rate</th><th className="num">Amount</th></tr></thead>
            <tbody>{b.lines.map((l, i) => <tr key={i}><td>{l.what}</td><td>{l.unit}</td><td className="num">{num(l.upto)}</td><td className="num">{num(l.qty)}</td><td className="num">{paise(l.rate)}</td><td className="num">{paise(l.amount)}</td></tr>)}</tbody>
          </table>
        </>
      )}
      <table className="keep ml-auto mt-6 max-w-[90mm]">
        <tbody>
          {(b.kind === "work" ? sums : []).filter(([, v]) => v).map(([k, v]) => <tr key={k}><td>{k}</td><td className="num">{v < 0 ? "− " : ""}{paise(Math.abs(v))}</td></tr>)}
          <tr><td className="font-bold">To pay</td><td className="num text-[12pt] font-bold">{paise(b.net)}</td></tr>
        </tbody>
      </table>
      {b.kind === "work" && d.items.some((i) => i.measures.some((m) => m.bill_id === b.id)) && (
        <>
          <h2>Measurements</h2>
          <table>
            <thead><tr><th>Work and place</th><th>Date</th><th>Nos × L × B × H</th><th className="num">Quantity</th></tr></thead>
            <tbody>{d.items.flatMap((i) => i.measures.filter((m) => m.bill_id === b.id).map((m) => <tr key={m.id}><td>{i.what}{m.place && <span className="block text-zinc-500">{m.place}</span>}</td><td className="whitespace-nowrap">{formatDate(m.on_date)}</td><td>{[m.nos, m.length, m.breadth, m.height].filter((v) => v !== null).map(num).join(" × ") || "—"}</td><td className="num">{num(m.qty)} {i.unit}</td></tr>))}</tbody>
          </table>
        </>
      )}
      <p className="mt-6 text-[8.5pt] text-zinc-500">This is an internal bill for measured work, not a GST tax invoice.</p>
      <Signatures left={`For ${site.company || "the company"}`} right={`For ${o.party}`} />
    </Paper>
  );
}

export function HandoverPaper() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const s = useSite(id);
  const checks = useChecks(id);
  const defects = useDefects(id);
  const docs = useDocuments(id, may(user, "see_cost"));
  return (
    <Gate errors={[s.error, checks.error, defects.error, docs.error]} ready={!!s.data && !!checks.data && !!defects.data && (!!docs.data || !may(user, "see_cost"))}>
      {() => {
        if (!s.data!.started) return <p className="p-10 text-center text-sm">The site has not been started yet.</p>;
        const { site, stages } = s.data as Extract<NonNullable<typeof s.data>, { started: true }>;
        const left = defects.data!.filter((d) => d.status !== "closed").sort((a, b) => a.number - b.number);
        const shown = docs.data?.filter((d) => d.shown) ?? [];
        const done = checks.data!.filter((c) => c.done_at);
        const last = stages.reduce<string | null>((a, x) => (x.done_on && (!a || x.done_on > a) ? x.done_on : a), null);
        return (
          <Paper title="Handover report" on={today()} company={site.company} phone={site.company_phone}>
            <Facts rows={[["Building", site.name], ["Handed over to", site.customer_name], ["Work", stages.every((x) => x.percent >= 100) ? `finished${last ? ` ${formatDate(last)}` : ""}` : `not finished: ${stages.filter((x) => x.percent < 100).map((x) => x.name).join(", ")}`]]} />
            <h2>Quality checks</h2>
            {done.length ? (
              <table>
                <thead><tr><th>Check</th><th>Place</th><th>Date</th><th>By</th><th className="num">Points OK</th></tr></thead>
                <tbody>{done.map((c) => <tr key={c.id}><td>{c.title}</td><td>{c.place}</td><td className="whitespace-nowrap">{formatDate(c.done_at)}</td><td>{c.by_name}</td><td className="num">{c.points.filter((x) => x.result === "ok").length} of {c.points.filter((x) => x.result !== "na").length}</td></tr>)}</tbody>
              </table>
            ) : <p>No finished checks.</p>}
            <h2>Points still to repair</h2>
            {left.length ? (
              <table>
                <thead><tr><th className="num">No.</th><th>Defect</th><th>Place</th><th>Status</th><th>Repair until</th></tr></thead>
                <tbody>{left.map((d) => <tr key={d.id}><td className="num">{d.number}</td><td>{d.title}</td><td>{d.place}</td><td>{DEFECT[d.status].label}</td><td className="whitespace-nowrap">{d.due_on ? formatDate(d.due_on) : ""}</td></tr>)}</tbody>
              </table>
            ) : <p>None. {defects.data!.length > 0 && `All ${defects.data!.length} points that were found are repaired and closed.`}</p>}
            {may(user, "see_cost") && <><h2>Documents handed over</h2>{shown.length ? <ul className="list-disc space-y-0.5 pl-5">{shown.map((d) => <li key={d.id}>{d.title} <span className="text-zinc-500">({d.kind})</span></li>)}</ul> : <p>None.</p>}</>}
            <h2>Filled in at the handover</h2>
            <table><tbody>{["Number of keys handed over", "Electricity meter reading", "Water meter reading", "Points noted by the customer"].map((x) => <tr key={x}><td className="w-1/2 py-3!">{x}</td><td /></tr>)}</tbody></table>
            <Signatures left={`For ${site.company || "the company"}`} right={site.customer_name || "Customer"} />
          </Paper>
        );
      }}
    </Gate>
  );
}
