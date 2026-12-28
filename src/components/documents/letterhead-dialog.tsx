"use client";
// Everything about the company that is printed on papers, once for all of them.
import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { docs } from "@/lib/documents/api";
import { useCompany, useDocsDo } from "@/lib/documents/hooks";
import { GROUPS, KINDS, kindKeys } from "@/lib/documents/kinds";
import { FOOTS, HEADS, LOOKS, newPage } from "@/lib/documents/looks";
import type { Company, FootStyle, HeadStyle, Kind, LookKey } from "@/lib/documents/types";
import { marketing } from "@/lib/marketing/api";
import { may } from "@/lib/auth";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Checkbox } from "@/components/ui/checkbox";
import { ColourPick } from "./colours";
import { Pick, PictureField } from "./pick";
import { Mini } from "./static";

const PREFIX: Partial<Record<Kind, string>> = { proposal: "PR", quotation: "QT", boq: "BOQ", agreement: "AGR", subcontract: "SUB", intent: "LOI", purchase_order: "PO", enquiry: "RFQ", comparison: "CMP", work_order: "WO", invoice: "INV", proforma: "PI", payment_request: "PAY", receipt: "RCT", credit_note: "CN", ra_bill: "RA", extra_work: "EW", challan: "DC", measurement: "MB", site_report: "DSR", minutes: "MOM", instruction: "SI", notice: "NTC", letter: "LTR", handover: "HO", completion: "CC", no_dues: "NDC", offer: "OFR", appointment: "APT", experience: "EXP", salary: "SAL", other: "DOC" };
const EMPTY: Company = { name: "", look: "site" };
const SAMPLE = { type: "doc", content: [{ type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "Quotation" }] }, ...["Thank you for asking us. This is how your documents will look: your colours, your letterhead and your signature, the same on every page.", "Everything on a document can still be changed when you write it."].map((text) => ({ type: "paragraph", content: [{ type: "text", text }] })), { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Payment" }] }, { type: "paragraph", content: [{ type: "text", text: "Half with the order, the rest when the work is finished." }] }] };

export function LetterheadDialog({ onClose }: { onClose: () => void }) {
  const company = useCompany();
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Your letterhead</DialogTitle>
          <DialogDescription>Fill this in once. It stands on every document.</DialogDescription>
        </DialogHeader>
        {company.isSuccess && <Body start={company.data ?? EMPTY} first={!company.data} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

type Part = "about" | "look" | "bank" | "numbers";
function Body({ start, first, onClose }: { start: Company; first: boolean; onClose: () => void }) {
  const { user } = useAuth();
  const admin = user?.role === "admin";
  const q = useQueryClient();
  const [c, setC] = React.useState(start);
  const [part, setPart] = React.useState<Part>("about");
  const set = (p: Partial<Company>) => setC((o) => ({ ...o, ...p }));
  const save = useDocsDo(docs.saveCompany, { done: "Letterhead saved", then: (r) => { q.setQueryData(["docs", "company"], r); onClose(); } });
  // what was typed for marketing need not be typed again
  const sees = may(user, "see_marketing");
  React.useEffect(() => {
    if (!first || !sees) return;
    let on = true;
    marketing.settings().then((m) => { if (on) setC((o) => ({ ...o, name: o.name || m.company, phone: o.phone || m.company_phone, website: o.website || m.website, address: o.address || m.address, accent: o.accent ?? (/^#[0-9a-f]{6}$/i.test(m.brand_color) ? m.brand_color : undefined) })); }, () => {});
    return () => { on = false; };
  }, [first, sees]);
  const text = (k: keyof Company, label: string, more: { hint?: string; area?: boolean; type?: string; upper?: boolean; place?: string } = {}) => {
    const id = `lh-${k}`, p = { id, value: String(c[k] ?? ""), placeholder: more.place, disabled: !admin, maxLength: more.area ? 400 : 160, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set({ [k]: more.upper ? e.target.value.toUpperCase().trim() : e.target.value }) };
    return <Field label={label} htmlFor={id} hint={more.hint} className={more.area ? "sm:col-span-2" : ""}>{more.area ? <Textarea {...p} className="min-h-16" /> : <Input {...p} type={more.type} />}</Field>;
  };
  const bank = (k: keyof NonNullable<Company["bank"]>, label: string) => <Field label={label} htmlFor={`lh-b-${k}`}><Input id={`lh-b-${k}`} autoComplete="off" disabled={!admin} maxLength={120} value={c.bank?.[k] ?? ""} onChange={(e) => set({ bank: { ...c.bank, [k]: e.target.value } })} /></Field>;
  const gstBad = !!c.gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/.test(c.gstin);
  const look = c.look ?? "site";
  const page = React.useMemo(() => ({ ...newPage(c, look), company: c }), [c, look]);
  const year = (() => { const d = new Date(), y = d.getMonth() >= 3 ? d.getFullYear() : d.getFullYear() - 1; return `${String(y % 100).padStart(2, "0")}-${String((y + 1) % 100).padStart(2, "0")}`; })();
  const example = (k: Kind) => (c.numbers?.[k] || `${PREFIX[k]}/{YEAR}/{N}`).replace("{YEAR}", year).replace("{MONTH}", String(new Date().getMonth() + 1).padStart(2, "0")).replace(/\{N(?::(\d))?\}/, (_, w) => String(c.starts?.[k] ?? 1).padStart(Number(w ?? 4), "0"));
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); save.mutate(c); }}>
      {!admin && <Callout title="Only an administrator can change the letterhead" />}
      <Segmented aria-label="Part" value={part} onChange={setPart} options={[{ value: "about", label: "Company" }, { value: "look", label: "Look" }, { value: "bank", label: "Bank" }, { value: "numbers", label: "Numbers and approval" }]} />
      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="min-h-80">
          {part === "about" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2 grid gap-4 sm:grid-cols-2">
                <PictureField label="Logo" hint="PNG without background looks best." value={c.logo} onChange={(logo) => set({ logo })} />
                <PictureField label="Stamp or seal" hint="Put next to your signature." value={c.stamp} onChange={(stamp) => set({ stamp })} />
              </div>
              {text("name", "Company name")}
              {text("tagline", "Line below the name", { place: "Builders since 2008" })}
              {text("address", "Address", { area: true })}
              {text("phone", "Phone", { type: "tel" })}
              {text("email", "Email", { type: "email" })}
              {text("website", "Website")}
              <Field label="GSTIN" htmlFor="lh-gstin" warning={gstBad ? "A GSTIN has 15 letters and digits, e.g. 29ABCDE1234F1Z5." : null}><Input id="lh-gstin" disabled={!admin} maxLength={15} value={c.gstin ?? ""} onChange={(e) => set({ gstin: e.target.value.toUpperCase().trim() })} /></Field>
              {text("pan", "PAN", { upper: true })}
              {text("rera", "RERA number")}
              {text("cin", "CIN (companies only)", { upper: true })}
              {text("signatory", "Who signs", { place: "Name" })}
              {text("role", "Position", { place: "Managing partner" })}
            </div>
          )}
          {part === "look" && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {(Object.keys(LOOKS) as LookKey[]).map((k) => (
                  <button key={k} type="button" disabled={!admin} aria-pressed={look === k} onClick={() => set({ look: k, accent: undefined, head: undefined, foot: undefined })} className={cn("relative overflow-hidden rounded-lg border text-left transition hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", look === k && "border-foreground ring-1 ring-foreground")}>
                    <span className="block h-9" style={{ background: LOOKS[k].accent }} />
                    <span className="block px-2.5 py-2"><b className="block text-[13px]" style={{ fontFamily: LOOKS[k].headFont }}>{LOOKS[k].name}</b><span className="text-[11px] text-muted-foreground">{LOOKS[k].about}</span></span>
                    {look === k && <Check className="absolute right-1.5 top-1.5 size-4 rounded-full bg-white p-0.5 text-black" />}
                  </button>
                ))}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Your colour"><ColourPick label="Your colour" value={page.accent} onChange={(accent) => set({ accent })} /></Field>
                <Field label="Letterhead" htmlFor="lh-head"><Pick id="lh-head" disabled={!admin} value={page.head.style} onChange={(e) => set({ head: e.target.value as HeadStyle })}>{(Object.entries(HEADS) as [HeadStyle, string][]).filter(([k]) => k !== "picture").map(([k, n]) => <option key={k} value={k}>{n}</option>)}</Pick></Field>
                <Field label="Foot of the page" htmlFor="lh-foot"><Pick id="lh-foot" disabled={!admin} value={page.foot.style} onChange={(e) => set({ foot: e.target.value as FootStyle })}>{(Object.entries(FOOTS) as [FootStyle, string][]).filter(([k]) => k !== "picture").map(([k, n]) => <option key={k} value={k}>{n}</option>)}</Pick></Field>
                {text("foot_text", "Text at the foot", { place: "Registered office, or a line you always print" })}
              </div>
            </div>
          )}
          {part === "bank" && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">Printed on invoices and payment requests. The assistant never sees it.</p>
              <div className="grid gap-4 sm:grid-cols-2">{bank("holder", "Account name")}{bank("account", "Account number")}{bank("name", "Bank")}{bank("branch", "Branch")}{bank("ifsc", "IFSC")}{bank("upi", "UPI ID")}</div>
            </div>
          )}
          {part === "numbers" && (
            <div className="space-y-4">
              <label className="flex items-start gap-3 rounded-xl border p-3.5 text-sm"><Checkbox checked={!!c.approval} disabled={!admin} onCheckedChange={(v) => set({ approval: v === true })} className="mt-0.5" /><span><b className="font-medium">An administrator approves documents with money first</b><span className="block text-xs text-muted-foreground">Quotations, orders, bills and agreements then wait until an administrator has said yes.</span></span></label>
              <p className="text-xs text-muted-foreground">A document gets its number when it is finished. {"{YEAR}"} is the financial year, {"{MONTH}"} the month, {"{N}"} the running number.</p>
              <div className="max-h-80 space-y-3 overflow-y-auto pr-2">
                {GROUPS.map((g) => (
                  <fieldset key={g}><legend className="mb-1.5 text-xs font-semibold text-muted-foreground">{g}</legend>
                    {kindKeys.filter((k) => KINDS[k].group === g).map((k) => (
                      <div key={k} className="grid grid-cols-[minmax(0,1fr)_9.5rem_4.5rem] items-center gap-2 py-1 text-[13px]">
                        <span className="min-w-0"><span className="block truncate">{KINDS[k].name}</span><span className="block truncate text-[11px] text-muted-foreground">next: {example(k)}</span></span>
                        <Input aria-label={`Pattern for ${KINDS[k].name}`} disabled={!admin} maxLength={40} className="h-8 text-xs" placeholder={`${PREFIX[k]}/{YEAR}/{N}`} value={c.numbers?.[k] ?? ""} onChange={(e) => set({ numbers: { ...c.numbers, [k]: e.target.value || undefined } })} />
                        <Input aria-label={`First number for ${KINDS[k].name}`} disabled={!admin} className="h-8 text-xs" inputMode="numeric" placeholder="1" value={c.starts?.[k] ?? ""} onChange={(e) => { const n = parseInt(e.target.value.replace(/\D/g, ""), 10); set({ starts: { ...c.starts, [k]: Number.isFinite(n) ? n : undefined } }); }} />
                      </div>
                    ))}
                  </fieldset>
                ))}
              </div>
            </div>
          )}
        </div>
        <div className="hidden md:block"><Mini title="Quotation" data={{ content: SAMPLE, page, fields: {} }} company={c} className="rounded-md border shadow-md" /></div>
      </div>
      <div className="flex justify-end gap-2"><Button type="button" variant="outline" onClick={onClose}>Close</Button>{admin && <Button type="submit" loading={save.isPending} disabled={!c.name.trim()}>Save</Button>}</div>
    </form>
  );
}
