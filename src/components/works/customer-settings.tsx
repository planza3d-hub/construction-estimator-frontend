"use client";
import * as React from "react";
import { Copy, ExternalLink, MessageCircle, RefreshCw } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { formatDateTime } from "@/lib/format";
import { works, type SiteSettings } from "@/lib/works/api";
import { useDo } from "@/lib/works/hooks";
import type { Site } from "@/lib/works/types";
import { whatsapp } from "@/lib/works/words";
import { copy } from "@/components/marketing/bits";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { SitePage, Tick } from "./bits";
import { customerUrl, onlyHere } from "./customer-link";

export function CustomerSettingsPage() {
  return (
    <SitePage title="Customer page" description="One private page for the customer: progress, photos, the 3D home, payments, approvals and papers. No password needed.">
      {({ id, site }) => <Body key={site.link_key} id={id} site={site} />}
    </SitePage>
  );
}

function Body({ id, site }: { id: string; site: Site }) {
  const { link_key, seen_at, name, customer_name, customer_phone, company, company_phone, pay_note, show_home, show_photos, show_payments, link_on } = site;
  const rest: SiteSettings = { customer_name, customer_phone, company, company_phone, pay_note, show_home, show_photos, show_payments, link_on };
  const [v, setV] = React.useState(rest);
  const [sure, setSure] = React.useState(false);
  const q = useQueryClient();
  const save = useDo((b: SiteSettings) => works.settings(id, b), { done: "Saved", failed: () => (void q.invalidateQueries({ queryKey: ["works"] }), false) });
  const renew = useDo(() => works.newLink(id), { done: "New link made. The old one no longer works", then: () => setSure(false) });
  if (!link_key) return <Card><CardContent className="p-6 text-sm text-muted-foreground">Sales, estimators and admins look after the customer page.</CardContent></Card>;
  const url = customerUrl(link_key);
  const text = `Dear ${v.customer_name || "customer"}, here is your own page for ${name}. You can follow the work, see your home in 3D, your payments, and answer our questions: ${url}${v.company ? ` – ${v.company}` : ""}`;
  const set = (k: keyof SiteSettings) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value });
  const changed = JSON.stringify(v) !== JSON.stringify(rest);
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <Card>
        <CardHeader><CardTitle>What the customer sees</CardTitle></CardHeader>
        <CardContent>
          <form className="space-y-5" onSubmit={(e) => (e.preventDefault(), save.mutate({ ...v, link_on: site.link_on }))}>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Customer" htmlFor="cs-n"><Input id="cs-n" maxLength={120} value={v.customer_name} onChange={set("customer_name")} /></Field>
              <Field label="Customer's phone" htmlFor="cs-p" hint="Its last 4 digits confirm an approval. The number is not shown on the page."><Input id="cs-p" type="tel" maxLength={30} value={v.customer_phone} onChange={set("customer_phone")} placeholder="98450 12345" /></Field>
              <Field label="Your company" htmlFor="cs-c"><Input id="cs-c" maxLength={120} value={v.company} onChange={set("company")} /></Field>
              <Field label="Phone for questions" htmlFor="cs-q"><Input id="cs-q" type="tel" maxLength={30} value={v.company_phone} onChange={set("company_phone")} /></Field>
            </div>
            <Field label="How to pay" htmlFor="cs-h" optional hint="Shown next to what is due, e.g. bank name, account and IFSC, or UPI ID."><Textarea id="cs-h" className="min-h-20" maxLength={600} value={v.pay_note} onChange={set("pay_note")} /></Field>
            <div className="space-y-2.5">
              <Tick checked={v.show_photos} onChange={(show_photos) => setV({ ...v, show_photos })}>Progress photos (those not marked internal)</Tick>
              <Tick checked={v.show_home} onChange={(show_home) => setV({ ...v, show_home })}>The home in 3D, to walk through</Tick>
              <Tick checked={v.show_payments} onChange={(show_payments) => setV({ ...v, show_payments })}>Payments: agreed, received and due</Tick>
            </div>
            <Button type="submit" disabled={!changed} loading={save.isPending}>Save</Button>
          </form>
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-3">
            <CardTitle>Private link</CardTitle>
            <Switch aria-label="Page is open" checked={site.link_on} disabled={save.isPending} onCheckedChange={(link_on) => save.mutate({ ...rest, link_on })} />
          </div>
          <CardDescription>{site.link_on ? (seen_at ? `The customer last opened it ${formatDateTime(seen_at)}.` : "Open. The customer has not looked yet.") : "Closed. Nobody can open the page."}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {site.link_on && (
            <>
              <Input readOnly aria-label="Link" value={url} onFocus={(e) => e.target.select()} className="text-xs" />
              <div className="grid grid-cols-2 gap-2">
                <Button size="sm" variant="outline" onClick={() => void copy(url, "Link copied")}><Copy /> Copy</Button>
                <Button size="sm" variant="outline" asChild><a href={`${url}?look=1`} target="_blank" rel="noreferrer"><ExternalLink /> Have a look</a></Button>
                {site.customer_phone && <Button size="sm" className="col-span-2" asChild><a href={whatsapp(site.customer_phone, text)} target="_blank" rel="noreferrer"><MessageCircle /> Send on WhatsApp</a></Button>}
              </div>
              {onlyHere(url) && <Callout title="Works only on this computer for now">The customer can open it once the software has its own internet address.</Callout>}
            </>
          )}
          <button type="button" onClick={() => setSure(true)} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"><RefreshCw className="size-3" /> Make a new link</button>
          <p className="text-xs text-muted-foreground">Whoever has the link can see the page. Approving extra work also needs the end of the phone number.</p>
        </CardContent>
      </Card>
      <ConfirmDialog open={sure} onOpenChange={setSure} title="Make a new link?" description="The old link stops working at once, and you have to send the customer the new one." confirmLabel="Make a new link" loading={renew.isPending} onConfirm={() => renew.mutate(undefined)} />
    </div>
  );
}
