"use client";
// Who hears about new requests, and connecting WhatsApp and the mail server.
import * as React from "react";
import Link from "next/link";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, CheckCircle2, CircleAlert, Clock, Mail, MessageCircle, Pause, Plus, RotateCw, Send, Unplug, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Switch } from "@/components/ui/switch";
import { PageContainer } from "@/components/layout/page";
import { useAlerts, useChange } from "@/hooks/help";
import { errorMessage } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { formatRelative } from "@/lib/format";
import { help } from "@/lib/help/api";
import type { AlertData, AlertLine, AlertSettings, Channel } from "@/lib/help/types";
import { cn } from "@/lib/utils";
import { HelpTabs } from "./bits";

const NAMES: Record<Channel, string> = { whatsapp: "WhatsApp", email: "Email" };
const ICONS = { whatsapp: MessageCircle, email: Mail };

export function Alerts() {
  const { user } = useAuth();
  return (
    <PageContainer className="max-w-6xl">
      <HelpTabs />
      {user?.role === "admin" ? <Loaded email={user.email} /> : <EmptyState icon={<Mail />} title="Alerts are set up by administrators" action={<Button asChild size="sm"><Link href="/help">Open the help center</Link></Button>} />}
    </PageContainer>
  );
}

function Loaded({ email }: { email: string }) {
  const q = useAlerts();
  if (q.isError && !q.data) return <ErrorState error={q.error} onRetry={() => void q.refetch()} />;
  if (!q.data) return <div className="space-y-4"><Skeleton className="h-10 w-72" /><Skeleton className="h-56 rounded-2xl" /><Skeleton className="h-72 rounded-2xl" /></div>;
  const s = q.data;
  return (
    <div className="space-y-10">
      <header><h1 className="text-3xl font-semibold tracking-tight">Alerts</h1><p className="mt-1.5 max-w-xl text-[15px] text-muted-foreground">Be told within seconds when somebody asks for help, wherever you are.</p></header>
      <section aria-label="Channels" className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
        <ChannelCard c="whatsapp" s={s} />
        <ChannelCard c="email" s={s} />
      </section>
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-10 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <Rules key={JSON.stringify(s.data)} s={s} own={email} />
        <Preview s={s} />
      </div>
      <Log list={s.log} />
    </div>
  );
}

function ChannelCard({ c, s }: { c: Channel; s: AlertSettings }) {
  const [open, setOpen] = React.useState(false);
  const [sure, setSure] = React.useState(false);
  const off = useChange(() => help.disconnect(c), { done: `${NAMES[c]} is disconnected`, then: () => setSure(false) });
  const test = useChange(() => help.test(c), { done: "The test is on its way. Watch the list below." });
  const Icon = ICONS[c];
  const on = s[c];
  const waits = c === "whatsapp" && s.whatsapp && s.whatsapp.text !== "APPROVED";
  return (
    <div className={cn("flex flex-col gap-5 rounded-2xl border bg-card p-6", !on && "border-dashed")}>
      <div className="flex items-start gap-4">
        <span className={cn("flex size-11 items-center justify-center rounded-xl", on ? "bg-success-soft text-success-soft-foreground" : "bg-muted text-muted-foreground")}><Icon className="size-5" /></span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold">{NAMES[c]}</h2>
          <p className="break-words text-sm text-muted-foreground">{on ? (c === "whatsapp" ? s.whatsapp!.shown || "Your business number" : `From ${s.email!.from}`) : c === "whatsapp" ? "Through your WhatsApp Business account" : "Through Gmail, Outlook or your own mail server"}</p>
        </div>
        {on ? <Badge variant={waits ? "warning" : "success"} dot>{waits ? "Almost ready" : "Connected"}</Badge> : <Badge dot>Not connected</Badge>}
      </div>
      {waits && <Callout tone="warning">{s.whatsapp!.text === "PENDING" || !s.whatsapp!.text ? "WhatsApp is still checking the text of the alerts. That usually takes a few minutes; alerts are sent as soon as it is approved." : s.whatsapp!.text === "REJECTED" ? "WhatsApp refused the text of the alerts. Look at “help_request_alert” in Meta’s WhatsApp Manager." : s.whatsapp!.text}</Callout>}
      <div className="mt-auto flex flex-wrap gap-2">
        {on ? (
          <>
            <Button size="sm" variant="outline" loading={test.isPending} onClick={() => test.mutate(undefined)}>{!test.isPending && <Send />} Send a test</Button>
            <Button size="sm" variant="ghost" onClick={() => setSure(true)}><Unplug /> Disconnect</Button>
          </>
        ) : (
          <Button size="sm" onClick={() => setOpen(true)}><Plus /> Connect {NAMES[c]}</Button>
        )}
      </div>
      {open && (c === "whatsapp" ? <WhatsAppDialog close={() => setOpen(false)} template={s.template} /> : <EmailDialog close={() => setOpen(false)} />)}
      <ConfirmDialog open={sure} onOpenChange={setSure} title={`Disconnect ${NAMES[c]}?`} description="The saved keys are deleted here, and no alerts are sent this way until you connect it again." confirmLabel="Disconnect" destructive loading={off.isPending} onConfirm={() => off.mutate(undefined)} />
    </div>
  );
}

function useConnect(c: Channel, close: () => void) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (b: object) => help.connect(c, b), onSuccess: () => (toast.success(`${NAMES[c]} is connected`), close(), void qc.invalidateQueries({ queryKey: ["help"] })) });
}

function WhatsAppDialog({ close, template }: { close: () => void; template: string }) {
  const [v, setV] = React.useState({ number_id: "", account_id: "", token: "" });
  const go = useConnect("whatsapp", close);
  const f = (k: keyof typeof v) => ({ id: `wa-${k}`, value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value.trim() }), autoComplete: "off" });
  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-w-xl">
        <DialogHeader><DialogTitle>Connect WhatsApp</DialogTitle><DialogDescription>You need a WhatsApp Business account with Meta’s Cloud API. The number that sends must be another one than the number that gets the alerts.</DialogDescription></DialogHeader>
        <ol className="list-decimal space-y-1.5 pl-5 text-[13px] leading-relaxed text-muted-foreground marker:font-semibold marker:text-foreground">
          <li>Open <a className="font-medium text-foreground underline underline-offset-2" href="https://developers.facebook.com/apps" target="_blank" rel="noreferrer">Meta for Developers</a>, choose your app and go to WhatsApp, “API Setup”. Both IDs stand there.</li>
          <li>For a token that does not run out, make a system user under Business settings. Give it whatsapp_business_messaging and whatsapp_business_management.</li>
        </ol>
        <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), go.mutate(v))}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Phone number ID" htmlFor="wa-number_id"><Input inputMode="numeric" {...f("number_id")} /></Field>
            <Field label="WhatsApp Business Account ID" htmlFor="wa-account_id"><Input inputMode="numeric" {...f("account_id")} /></Field>
          </div>
          <Field label="Access token" htmlFor="wa-token" hint="Kept encrypted, and never shown again."><Input type="password" {...f("token")} /></Field>
          <details className="rounded-lg border px-3 py-2 text-[13px]"><summary className="cursor-pointer font-medium">The text we hand in to WhatsApp</summary><p className="mt-2 whitespace-pre-line text-muted-foreground">{template}</p></details>
          {go.isError && <Callout tone="danger" title="Not connected">{errorMessage(go.error)}</Callout>}
          <DialogFooter><Button type="button" variant="outline" onClick={close}>Cancel</Button><Button type="submit" loading={go.isPending} disabled={!v.number_id || !v.account_id || !v.token}>Check and connect</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const MAILS = [
  { value: "gmail", label: "Gmail or Google Workspace", host: "smtp.gmail.com", port: 587 },
  { value: "outlook", label: "Outlook or Microsoft 365", host: "smtp.office365.com", port: 587 },
  { value: "zoho", label: "Zoho Mail", host: "smtp.zoho.in", port: 465 },
  { value: "own", label: "Another mail server", host: "", port: 587 },
];

function EmailDialog({ close }: { close: () => void }) {
  const [kind, setKind] = React.useState("gmail");
  const [v, setV] = React.useState({ host: MAILS[0].host, port: 587, user: "", password: "", from: "", from_name: "Planza3D Help" });
  const go = useConnect("email", close);
  const f = (k: "host" | "user" | "password" | "from" | "from_name") => ({ id: `ml-${k}`, value: v[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => setV({ ...v, [k]: e.target.value }) });
  const own = kind === "own";
  return (
    <Dialog open onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-w-xl">
        <DialogHeader><DialogTitle>Connect email</DialogTitle><DialogDescription>Alerts are sent from this mailbox.</DialogDescription></DialogHeader>
        <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), go.mutate(own ? { ...v, port: Number(v.port) } : { ...v, user: v.from }))}>
          <Field label="Mail service" htmlFor="ml-kind"><Select id="ml-kind" value={kind} options={MAILS} onChange={(k) => { const m = MAILS.find((x) => x.value === k)!; setKind(m.value); setV({ ...v, host: m.host, port: m.port }); }} /></Field>
          {own && <div className="grid gap-4 sm:grid-cols-[1fr_7rem]"><Field label="Mail server" htmlFor="ml-host"><Input {...f("host")} placeholder="smtp.yourcompany.com" /></Field><Field label="Port" htmlFor="ml-port"><Input id="ml-port" type="number" min={1} max={65535} value={v.port} onChange={(e) => setV({ ...v, port: Number(e.target.value) })} /></Field></div>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Email address" htmlFor="ml-from"><Input type="email" autoComplete="off" {...f("from")} placeholder="help@yourcompany.com" /></Field>
            <Field label="Sender name" htmlFor="ml-from_name"><Input maxLength={80} {...f("from_name")} /></Field>
          </div>
          {own && <Field label="User name" htmlFor="ml-user" optional><Input autoComplete="off" {...f("user")} /></Field>}
          <Field label={kind === "gmail" ? "App password" : "Password"} htmlFor="ml-password" hint={kind === "gmail" ? <>Google does not take your usual password here. Make one at <a className="underline underline-offset-2" href="https://myaccount.google.com/apppasswords" target="_blank" rel="noreferrer">myaccount.google.com/apppasswords</a>. It has 16 letters.</> : "Kept encrypted, and never shown again."}><Input type="password" autoComplete="new-password" {...f("password")} /></Field>
          {kind === "outlook" && <Callout tone="info">Microsoft has switched off passwords for many mailboxes. If it is refused, your administrator must allow “Authenticated SMTP”, or use another mailbox.</Callout>}
          {go.isError && <Callout tone="danger" title="Not connected">{errorMessage(go.error)}</Callout>}
          <DialogFooter><Button type="button" variant="outline" onClick={close}>Cancel</Button><Button type="submit" loading={go.isPending} disabled={!v.from || !v.host || (!own && !v.password)}>Check and connect</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function Rules({ s, own }: { s: AlertSettings; own: string }) {
  const [d, setD] = React.useState<AlertData>(() => ({ ...s.data, phones: s.data.phones.length ? s.data.phones.map((p) => ({ ...p, number: `+${p.number}` })) : [{ name: "", number: "" }], emails: s.data.emails.length ? s.data.emails : [""] }));
  const save = useChange(() => help.save({ ...d, phones: d.phones.filter((p) => p.number.trim()), emails: d.emails.filter((e) => e.trim()) }), { done: "Saved" });
  const phone = (i: number, x: Partial<{ name: string; number: string }>) => setD({ ...d, phones: d.phones.map((p, j) => (j === i ? { ...p, ...x } : p)) });
  const tick = (k: "replies" | "only_blocked" | "tell_person", title: string, text: string) => (
    <label className="flex cursor-pointer items-start gap-4 py-4"><span className="flex-1"><span className="block text-sm font-medium">{title}</span><span className="block text-[13px] text-muted-foreground">{text}</span></span><Switch checked={d[k]} onCheckedChange={(v) => setD({ ...d, [k]: v })} /></label>
  );
  return (
    <form className="space-y-8" onSubmit={(e) => (e.preventDefault(), save.mutate(undefined))}>
      <section className="space-y-4">
        <h2 className="font-display text-xl font-semibold tracking-tight">Who is told</h2>
        <div className="space-y-2">
          <p className="text-[13px] font-medium">WhatsApp numbers</p>
          {d.phones.map((p, i) => (
            <div key={i} className="flex gap-2">
              <Input aria-label={`Number ${i + 1}`} type="tel" value={p.number} onChange={(e) => phone(i, { number: e.target.value })} placeholder="+91 98765 43210" />
              <Input aria-label={`Name ${i + 1}`} className="max-w-44" value={p.name} onChange={(e) => phone(i, { name: e.target.value })} placeholder="Name" />
              <Button type="button" variant="ghost" size="icon" aria-label="Remove this number" onClick={() => setD({ ...d, phones: d.phones.filter((_, j) => j !== i) })}><X /></Button>
            </div>
          ))}
          <Button type="button" variant="ghost" size="sm" className="-ml-3" disabled={d.phones.length >= 10} onClick={() => setD({ ...d, phones: [...d.phones, { name: "", number: "" }] })}><Plus /> Add a number</Button>
        </div>
        <div className="space-y-2">
          <p className="text-[13px] font-medium">Email addresses</p>
          {d.emails.map((e, i) => (
            <div key={i} className="flex gap-2">
              <Input aria-label={`Email ${i + 1}`} type="email" value={e} onChange={(x) => setD({ ...d, emails: d.emails.map((y, j) => (j === i ? x.target.value : y)) })} placeholder={own || "you@company.com"} />
              <Button type="button" variant="ghost" size="icon" aria-label="Remove this address" onClick={() => setD({ ...d, emails: d.emails.filter((_, j) => j !== i) })}><X /></Button>
            </div>
          ))}
          <div className="-ml-3 flex flex-wrap">
            <Button type="button" variant="ghost" size="sm" disabled={d.emails.length >= 10} onClick={() => setD({ ...d, emails: [...d.emails, ""] })}><Plus /> Add an address</Button>
            {own && !d.emails.includes(own) && <Button type="button" variant="ghost" size="sm" onClick={() => setD({ ...d, emails: [...d.emails.filter(Boolean), own] })}><Mail /> Use {own}</Button>}
          </div>
        </div>
      </section>
      <section>
        <h2 className="font-display text-xl font-semibold tracking-tight">When</h2>
        <div className="mt-1 divide-y border-b">
          {tick("replies", "Also when somebody writes again", "Otherwise only new requests are sent.")}
          {tick("only_blocked", "Only when somebody can’t go on working", "Everything else waits in the inbox.")}
          {tick("tell_person", "Tell the person by email too", "When their request arrives, is answered and is solved.")}
        </div>
      </section>
      <Field label="Web address of the app" htmlFor="al-address" hint="The links in alerts start with it. On your phone they open only when the app has a public address."><Input id="al-address" value={d.address} onChange={(e) => setD({ ...d, address: e.target.value })} /></Field>
      <Button type="submit" loading={save.isPending}>{!save.isPending && <Check />} Save</Button>
    </form>
  );
}

/** What arrives on the phone. */
function Preview({ s }: { s: AlertSettings }) {
  const words = ["URGENT: Problem #1001", "Asha Rao", "The 3D view stays white", "Since this morning the 3D view of my plan is empty."];
  return (
    <aside className="space-y-3 lg:sticky lg:top-20">
      <h2 className="text-[13px] font-medium text-muted-foreground">This is how it arrives</h2>
      <div className="rounded-[2rem] bg-[#14181c] p-2.5 shadow-xl">
        <div className="overflow-hidden rounded-[1.5rem] bg-[#ece5dc]">
          <p className="flex items-center gap-2.5 bg-[#0b5c50] px-4 py-3 text-sm font-medium text-white"><span className="flex size-7 items-center justify-center rounded-full bg-white/20"><MessageCircle className="size-3.5" /></span>{s.whatsapp?.shown.split(",")[0] || "Your business"}</p>
          <div className="min-h-64 p-3">
            <div className="max-w-[92%] whitespace-pre-line rounded-lg rounded-tl-none bg-white px-3 py-2 text-[13px] leading-relaxed text-[#14181c] shadow-sm">
              {s.template.split(/\{\{(\d)\}\}/).map((t, i) => (i % 2 ? <strong key={i} className="font-semibold">{words[Number(t) - 1]}</strong> : t))}
              <span className="mt-1 block text-right text-[11px] text-[#596069]">10:42</span>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}

const LOOK: Record<AlertLine["state"], { name: string; icon: typeof Check; cls: string }> = {
  sent: { name: "Sent", icon: CheckCircle2, cls: "text-success" },
  waiting: { name: "Waiting", icon: Clock, cls: "text-warning-soft-foreground" },
  sending: { name: "Sending", icon: Clock, cls: "text-info" },
  held: { name: "Not sent yet", icon: Pause, cls: "text-muted-foreground" },
  failed: { name: "Not sent", icon: CircleAlert, cls: "text-danger" },
};

function Log({ list }: { list: AlertLine[] }) {
  const [all, setAll] = React.useState(false);
  const again = useChange((id: string) => help.again(id), { done: "On its way" });
  return (
    <section className="space-y-3">
      <h2 className="font-display text-xl font-semibold tracking-tight">Last alerts</h2>
      {list.length === 0 ? <p className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">Nothing yet. Save who is told, and every new request shows up here.</p> : (
        <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
          {(all ? list : list.slice(0, 8)).map((a) => {
            const [l, Icon] = [LOOK[a.state], ICONS[a.channel]];
            return (
              <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-5">
                <Icon aria-label={NAMES[a.channel]} className="size-4 text-muted-foreground" />
                <div className="min-w-0 flex-1 basis-56">
                  <p className="truncate text-sm font-medium">{a.request_id && a.event !== "test" ? <Link className="hover:underline" href={`/help/desk?open=${a.request_id}`}>{a.subject}</Link> : a.subject}</p>
                  <p className="truncate text-xs text-muted-foreground">To {a.channel === "whatsapp" ? `+${a.to}` : a.to}, {formatRelative(a.at)}</p>
                  {a.error && <p className="mt-0.5 text-xs text-danger">{a.error}</p>}
                </div>
                <span className={cn("flex items-center gap-1.5 text-[13px] font-medium", l.cls)}><l.icon className="size-3.5" /> {l.name}</span>
                {(a.state === "held" || a.state === "failed") && <Button variant="ghost" size="xs" loading={again.isPending && again.variables === a.id} onClick={() => again.mutate(a.id)}><RotateCw /> Send now</Button>}
              </li>
            );
          })}
        </ul>
      )}
      {list.length > 8 && <Button variant="ghost" size="sm" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show the last ${list.length}`}</Button>}
    </section>
  );
}
