"use client";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { Bot, BarChart3, ChevronDown, Clapperboard, Copy, Globe, Image as ImageIcon, Megaphone, MessageCircle, Mic, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/lib/auth";
import { formatRelative } from "@/lib/format";
import { marketing } from "@/lib/marketing/api";
import { mk, useAct, useConnections, useMarketingSettings, useTemplates } from "@/lib/marketing/hooks";
import type { Account, Choices, Connections, MarketingSettings, Provider } from "@/lib/marketing/types";
import { languageName, languageOptions } from "@/lib/marketing/words";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { Switch } from "@/components/ui/switch";
import { copy } from "./bits";

export function SetupPage() {
  const router = useRouter();
  const back = useSearchParams().get("google");
  const admin = useAuth().user?.role === "admin";
  const settings = useMarketingSettings();
  const conn = useConnections();
  const [open, setOpen] = React.useState<Provider | null>(back === "choose" ? "google" : null);
  // Google sends the user back here with the result in the address
  React.useEffect(() => {
    if (!back) return;
    if (back === "connected") toast.success("Google is connected");
    else if (back === "failed") toast.error("Google did not confirm the connection. Please try again.");
    router.replace("/marketing/setup", { scroll: false });
  }, [back, router]);
  const failed = settings.error ?? conn.error;
  if (failed) return <Card><ErrorState error={failed} onRetry={() => { void settings.refetch(); void conn.refetch(); }} /></Card>;
  if (!settings.data || !conn.data) return <div className="space-y-4"><Skeleton className="h-56" /><Skeleton className="h-72" /></div>;
  return (
    <div className="space-y-5">
      {!admin && <Callout>Only an administrator can change these settings.</Callout>}
      <Accounts conn={conn.data} admin={admin} onOpen={setOpen} />
      <Settings key={JSON.stringify(settings.data)} start={settings.data} admin={admin} conn={conn.data} />
      {admin && conn.data.addresses && <Website conn={conn.data} />}
      {open && <ConnectDialog key={open} provider={open} conn={conn.data} onClose={() => setOpen(null)} />}
    </div>
  );
}

const ACCOUNTS: { id: Provider; name: string; text: string; icon: typeof Megaphone }[] = [
  { id: "meta", name: "Facebook and Instagram", text: "Your ads, the people who fill in the forms, and posting from Create.", icon: Megaphone },
  { id: "google", name: "Google and YouTube", text: "Search and video ads, their cost, and the leads from their forms.", icon: BarChart3 },
  { id: "whatsapp", name: "WhatsApp of your company", text: "Chats, approved templates and automatic messages.", icon: MessageCircle },
  { id: "sarvam", name: "AI calling assistant (Sarvam AI)", text: "Calls your leads in twelve Indian languages and writes down the result.", icon: Bot },
  { id: "youtube", name: "YouTube channel", text: "Puts your finished videos on your channel.", icon: Clapperboard },
  { id: "pictures", name: "AI photos and film clips (Google)", text: "Makes photos and moving clips for your designs from a sentence.", icon: ImageIcon },
  { id: "voice", name: "Voice for videos (Sarvam AI)", text: "Speaks your videos in eleven Indian languages.", icon: Mic },
];
const accountName = (a: Account) => ["account_name", "page_name", "number_name", "agent_phone", "channel"].map((k) => a.config[k]).filter((x): x is string => typeof x === "string" && !!x).slice(0, 2).join(" · ");

function Accounts({ conn, admin, onOpen }: { conn: Connections; admin: boolean; onOpen: (p: Provider) => void }) {
  const [off, setOff] = React.useState<Provider | null>(null);
  const cut = useAct((p: Provider) => marketing.disconnect(p), { done: "Disconnected", then: () => setOff(null) });
  return (
    <Card>
      <CardHeader><CardTitle>Accounts</CardTitle><CardDescription>Each one works by itself. Keys are stored encrypted and are never shown again.</CardDescription></CardHeader>
      <CardContent className="grid gap-3 md:grid-cols-2">
        {ACCOUNTS.map((p) => {
          const a = conn.accounts[p.id];
          const [label, variant] = !a ? (["Not connected", "neutral"] as const) : a.status === "connected" ? (["Connected", "success"] as const) : a.status === "error" ? (["Needs your attention", "danger"] as const) : (["Not finished", "warning"] as const);
          return (
            <div key={p.id} className="flex flex-col rounded-xl border p-5">
              <div className="flex items-start gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary-soft-foreground"><p.icon className="size-4" /></span>
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold">{p.name}</h3>
                  <p className="mt-0.5 text-[13px] text-muted-foreground">{(a && accountName(a)) || p.text}</p>
                </div>
              </div>
              {a?.error && <p className="mt-3 text-[13px] text-danger-soft-foreground">{a.error}</p>}
              <div className="mt-auto flex flex-wrap items-center gap-2 pt-4">
                <Badge variant={variant} dot>{label}</Badge>
                {a?.synced_at && <span className="text-xs text-muted-foreground">checked {formatRelative(a.synced_at)}</span>}
                {admin && (
                  <span className="ml-auto flex gap-1.5">
                    {a && <Button size="sm" variant="ghost" onClick={() => setOff(p.id)}>Disconnect</Button>}
                    <Button size="sm" variant={a?.status === "connected" ? "outline" : "default"} onClick={() => onOpen(p.id)}>{!a ? "Connect" : a.status === "pending" ? "Finish" : "Change"}</Button>
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </CardContent>
      <ConfirmDialog
        open={!!off}
        onOpenChange={(o) => !o && setOff(null)}
        destructive
        title={`Disconnect ${ACCOUNTS.find((a) => a.id === off)?.name}?`}
        description="The saved keys are deleted here. Your leads, chats and figures stay."
        confirmLabel="Disconnect"
        loading={cut.isPending}
        onConfirm={() => off && cut.mutate(off)}
      />
    </Card>
  );
}

function CopyLine({ label, value }: { label: string; value: string }) {
  const id = React.useId();
  return (
    <Field label={label} htmlFor={id}>
      <div className="flex gap-2">
        <Input id={id} readOnly value={value} className="font-mono text-xs" onFocus={(e) => e.target.select()} />
        <Button type="button" variant="outline" size="icon" aria-label={`Copy: ${label}`} onClick={() => copy(value)}><Copy /></Button>
      </div>
    </Field>
  );
}

type Part = { key: string; label: string; hidden?: boolean; optional?: boolean; hint?: string };
const SYSTEM_USER = "In Meta Business settings open Users, then System users, and add one with the role Admin.";
const GUIDE: Record<Provider, { title: string; steps: React.ReactNode[]; parts: Part[]; note?: string }> = {
  meta: {
    title: "Connect Facebook and Instagram",
    steps: [
      <>Open <A href="https://developers.facebook.com/apps">developers.facebook.com/apps</A>, create an app of the type Business and connect it to your business.</>,
      <>{SYSTEM_USER} Give it your ad account, your Facebook page and the app.</>,
      <>Press &quot;Generate token&quot;, choose the app, no end date, and tick: ads_read, ads_management, leads_retrieval, pages_show_list, pages_read_engagement, pages_manage_ads, pages_manage_metadata. To post from here also pages_manage_posts, instagram_basic and instagram_content_publish. For WhatsApp also whatsapp_business_management and whatsapp_business_messaging.</>,
      <>Copy the app secret from the app&apos;s Settings, Basic.</>,
    ],
    parts: [{ key: "token", label: "Access token", hidden: true }, { key: "app_secret", label: "App secret", hidden: true }],
    note: "Instagram ads run through the same ad account, so nothing else is needed for them.",
  },
  whatsapp: {
    title: "Connect the WhatsApp of your company",
    steps: [
      <>Open WhatsApp Manager in your Meta Business settings. Add the phone number there. A number that is used in the normal WhatsApp app must first be moved.</>,
      <>Give the system user from the Facebook step access to the WhatsApp account.</>,
      <>Copy the &quot;WhatsApp Business Account ID&quot; from the account settings.</>,
    ],
    parts: [
      { key: "account_id", label: "WhatsApp Business Account ID" },
      { key: "token", label: "Access token", hidden: true, optional: true, hint: "Empty: the same as for Facebook" },
      { key: "app_secret", label: "App secret", hidden: true, optional: true, hint: "Empty: the same as for Facebook" },
    ],
    note: "Meta charges your WhatsApp account for template messages. Answers within 24 hours after a customer wrote are the exception.",
  },
  google: {
    title: "Connect Google and YouTube",
    steps: [
      <>Open <A href="https://console.cloud.google.com/apis/library/googleads.googleapis.com">Google Cloud</A>, create a project and switch on the Google Ads API.</>,
      <>Under &quot;Credentials&quot; create an OAuth client of the type Web application and add the address below as a redirect address.</>,
      <>Copy the client ID and the client secret here. Then sign in at Google with the account that manages your ads.</>,
    ],
    parts: [
      { key: "client_id", label: "Client ID" },
      { key: "client_secret", label: "Client secret", hidden: true },
      { key: "manager_id", label: "Manager account number", optional: true, hint: "Only when an agency or manager account runs your ads" },
    ],
  },
  sarvam: {
    title: "Connect the calling assistant",
    steps: [
      <>Create an account at <A href="https://apps.sarvam.ai">apps.sarvam.ai</A> and make a new voice agent.</>,
      <>Copy the first sentence, the instructions and the variables from below into the agent and publish it.</>,
      <>Rent a phone number there and connect it to the agent.</>,
      <>Create an API key and copy the ids here. Organisation, workspace and agent id are in the address of the agent&apos;s page.</>,
    ],
    parts: [
      { key: "api_key", label: "API key", hidden: true },
      { key: "org_id", label: "Organisation id" },
      { key: "workspace_id", label: "Workspace id" },
      { key: "app_id", label: "Agent id (app id)" },
      { key: "app_version", label: "Agent version", hint: "The number of the published version" },
      { key: "connection_id", label: "Phone connection id" },
      { key: "agent_phone", label: "Phone number of the assistant" },
    ],
    note: "Sarvam charges your account for each connected minute and for the number.",
  },
  youtube: {
    title: "Connect your YouTube channel",
    steps: [
      <>Open <A href="https://console.cloud.google.com/apis/library/youtube.googleapis.com">Google Cloud</A> and switch on the YouTube Data API v3 in your project.</>,
      <>Under &quot;Credentials&quot; create an OAuth client of the type Web application and add the address below as a redirect address. The client of Google Ads can be used too.</>,
      <>Then sign in at Google with the account of your channel.</>,
    ],
    parts: [
      { key: "client_id", label: "Client ID", optional: true, hint: "Empty: the same as for Google Ads" },
      { key: "client_secret", label: "Client secret", hidden: true, optional: true, hint: "Empty: the same as for Google Ads" },
    ],
    note: "Until Google has checked your Cloud project, YouTube can keep uploaded videos private. You then make them public in YouTube Studio.",
  },
  pictures: {
    title: "Connect AI photos and film clips",
    steps: [
      <>Open <A href="https://aistudio.google.com/apikey">Google AI Studio</A>, sign in with the Google account of your company and create an API key.</>,
      <>Switch on billing for its project; photos and clips are not part of the free use.</>,
    ],
    parts: [{ key: "api_key", label: "API key", hidden: true }],
    note: "Google charges your account: about ₹5 for a photo and about ₹9 for each second of a film clip. Prices can change.",
  },
  voice: {
    title: "Connect the voice for videos",
    steps: [<>Create an account at <A href="https://dashboard.sarvam.ai">dashboard.sarvam.ai</A>, add credit and create an API key.</>],
    parts: [{ key: "api_key", label: "API key", hidden: true }],
    note: "Sarvam charges your account about ₹3 for 1,000 letters, so roughly ₹1 for a video.",
  },
};

function A({ href, children }: { href: string; children: React.ReactNode }) {
  return <a href={href} target="_blank" rel="noreferrer" className="underline underline-offset-2">{children}</a>;
}

function ConnectDialog({ provider, conn, onClose }: { provider: Provider; conn: Connections; onClose: () => void }) {
  const g = GUIDE[provider];
  const old = conn.accounts[provider];
  const kept = (k: string) => (typeof old?.config[k] === "string" ? (old.config[k] as string) : "");
  const [v, setV] = React.useState<Record<string, string>>(() => Object.fromEntries(g.parts.filter((p) => !p.hidden).map((p) => [p.key, p.key === "app_version" && !old ? "1" : String(old?.config[p.key] ?? "")])));
  const [choose, setChoose] = React.useState<Choices | null>(old?.config.choose ?? null);
  const [chosen, setChosen] = React.useState<Record<string, string>>({});
  const lists: { key: string; label: string; items: { value: string; label: string }[] }[] = [
    { key: "account_id", label: "Ad account", items: (choose?.accounts ?? []).map((x) => ({ value: x.id, label: x.name })) },
    { key: "page_id", label: "Facebook page", items: (choose?.pages ?? []).map((x) => ({ value: x.id, label: x.name })) },
    { key: "number_id", label: "Phone number", items: (choose?.numbers ?? []).map((x) => ({ value: x.id, label: x.name })) },
    { key: "customer_id", label: "Google Ads account", items: (choose?.customers ?? []).map((x) => ({ value: x, label: x.replace(/^(\d{3})(\d{3})(\d{4})$/, "$1-$2-$3") })) },
  ].filter((l) => l.items.length > 0);
  // one possible choice needs no question, but the service must hear it
  const pick: Record<string, string> = { ...Object.fromEntries(lists.map((l) => [l.key, l.items.length === 1 ? l.items[0].value : kept(l.key)]).filter(([, x]) => x)), ...chosen };
  const save = useAct(() => marketing.connect(provider, { ...(provider === "whatsapp" ? { number_id: "" } : {}), ...v, ...pick }), {
    done: (r) => (r.ok ? "Connected" : null),
    then: (r) => {
      if (r.go) window.location.assign(r.go);
      else if (r.choose) setChoose(r.choose);
      else onClose();
    },
  });
  const missing = g.parts.some((p) => !p.optional && !(v[p.key] ?? "").trim() && !(p.hidden && old));
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{choose ? "Which one should be used?" : g.title}</DialogTitle>
          <DialogDescription>{choose ? "The key works. It sees more than one account." : "You need this only once."}</DialogDescription>
        </DialogHeader>
        <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); save.mutate(undefined); }}>
          {choose ? (
            <div className="space-y-4">{lists.map((l) => <Field key={l.key} label={l.label} htmlFor={`cn-${l.key}`}><Select id={`cn-${l.key}`} value={pick[l.key] ?? null} onChange={(x) => setChosen({ ...chosen, [l.key]: x ?? "" })} options={l.items} /></Field>)}</div>
          ) : (
            <>
              <ol className="space-y-2.5 text-[13px]">
                {g.steps.map((s, i) => <li key={i} className="flex gap-3"><span className="tabular flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-medium">{i + 1}</span><span className="min-w-0 break-words">{s}</span></li>)}
              </ol>
              {(provider === "google" || provider === "youtube") && <CopyLine label="Redirect address" value={conn.google_back} />}
              {provider === "sarvam" && <Assistant />}
              <div className="grid gap-4 sm:grid-cols-2">
                {g.parts.map((p) => (
                  <Field key={p.key} label={p.label} htmlFor={`cn-${p.key}`} optional={p.optional} hint={p.hidden && old ? "Saved. Leave empty to keep it." : p.hint} className={p.hidden ? "sm:col-span-2" : undefined}>
                    <Input id={`cn-${p.key}`} type={p.hidden ? "password" : "text"} autoComplete={p.hidden ? "new-password" : "off"} spellCheck={false} value={v[p.key] ?? ""} onChange={(e) => setV({ ...v, [p.key]: e.target.value })} />
                  </Field>
                ))}
              </div>
              {(provider === "meta" || provider === "whatsapp") && conn.addresses && (
                conn.public ? (
                  <details className="rounded-xl border p-4 text-[13px]">
                    <summary className="cursor-pointer font-medium">{provider === "meta" ? "New leads within seconds" : "Receive the answers of customers"}</summary>
                    <div className="mt-3 space-y-3">
                      <p className="text-muted-foreground">In your app at Meta open Webhooks, enter these two and subscribe to {provider === "meta" ? "\"leadgen\" for Page" : "\"messages\" for WhatsApp Business Account"}.</p>
                      <CopyLine label="Callback address" value={conn.addresses.meta} />
                      <CopyLine label="Verify token" value={conn.addresses.meta_word} />
                    </div>
                  </details>
                ) : (
                  <p className="rounded-lg bg-muted/60 p-3 text-[13px] text-muted-foreground">
                    {provider === "meta" ? "This server has no public internet address, so new leads are fetched every few minutes instead of at once." : "This server has no public internet address yet. You can send messages, but answers of customers arrive only once it has one."}
                  </p>
                )
              )}
              {g.note && <p className="text-xs text-muted-foreground">{g.note}</p>}
            </>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={save.isPending} disabled={choose ? lists.some((l) => !pick[l.key]) : missing}>{(provider === "google" || provider === "youtube") && !choose && !(old?.status === "connected") ? "Go on to Google" : "Check and connect"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** What to paste into the voice agent at Sarvam. */
function Assistant() {
  const d = useQuery({ queryKey: mk.assistant, queryFn: marketing.assistant }).data;
  if (!d) return <Skeleton className="h-24" />;
  return (
    <details className="rounded-xl border p-4 text-[13px]">
      <summary className="cursor-pointer font-medium">Texts for your voice agent</summary>
      <div className="mt-4 space-y-4">
        <CopyLine label="First sentence" value={d.first} />
        <Field label="Instructions" aside={<Button type="button" size="xs" variant="outline" onClick={() => copy(d.instructions, "Instructions copied")}><Copy /> Copy</Button>}>
          <Textarea readOnly aria-label="Instructions" value={d.instructions} className="min-h-40 text-xs" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          {([["Variables it receives", d.variables], ["Results it gives back", d.results]] as const).map(([t, l]) => (
            <div key={t}><p className="font-medium">{t}</p><p className="mt-1 break-words font-mono text-xs text-muted-foreground">{l.join(", ")}</p></div>
          ))}
        </div>
      </div>
    </details>
  );
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function Settings({ start, admin, conn }: { start: MarketingSettings; admin: boolean; conn: Connections }) {
  const [v, setV] = React.useState(start);
  const set = <K extends keyof MarketingSettings>(k: K, x: MarketingSettings[K]) => setV((o) => ({ ...o, [k]: x }));
  const save = useAct(() => marketing.saveSettings({ ...v, team: v.team.filter((m) => m.name.trim()) }), { done: "Settings saved" });
  const all = useTemplates().data?.templates.filter((t) => t.channel === "whatsapp") ?? [];
  const approved = all.filter((t) => t.status === "APPROVED").map((t) => ({ value: t.id, label: `${t.title} (${languageName(t.language)})` }));
  const dirty = JSON.stringify(v) !== JSON.stringify(start);
  const whatsapp = conn.accounts.whatsapp?.status === "connected";
  const sarvam = conn.accounts.sarvam?.status === "connected";
  const text = (k: "company" | "agent_name" | "company_phone" | "website" | "address" | "services" | "cities" | "price_note") => ({ id: `st-${k}`, value: v[k], disabled: !admin, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set(k, e.target.value) });
  const number = (k: "call_after_minutes" | "call_tries" | "retry_hours" | "calls_at_once" | "enquiry_days", min: number, max: number) => ({ id: `st-${k}`, type: "number", min, max, value: v[k], disabled: !admin, onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(k, Number(e.target.value)) });
  const pickTemplate = (id: string, value: string | null, onChange: (x: string | null) => void) => (
    <Select aria-label="Template" id={id} value={value} onChange={onChange} disabled={!admin || !approved.length} placeholder={approved.length ? "Choose a template" : "No approved template yet"} options={approved} />
  );
  return (
    <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); save.mutate(undefined); }}>
      <div className="grid gap-5 xl:grid-cols-[1fr_380px]">
        <Card>
          <CardHeader><CardTitle>Your company</CardTitle><CardDescription>Used in every message and call.</CardDescription></CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            <Field label="Company name" htmlFor="st-company"><Input {...text("company")} maxLength={120} /></Field>
            <Field label="Phone for customers" htmlFor="st-company_phone"><Input {...text("company_phone")} type="tel" /></Field>
            <Field label="Website" htmlFor="st-website"><Input {...text("website")} /></Field>
            <Field label="Cities you work in" htmlFor="st-cities"><Input {...text("cities")} placeholder="e.g. Bengaluru, Mysuru" /></Field>
            <Field label="Office address" htmlFor="st-address" className="sm:col-span-2"><Input {...text("address")} /></Field>
            <Field label="What you offer" htmlFor="st-services" className="sm:col-span-2"><Input {...text("services")} /></Field>
            <Field label="What the assistant may say about prices" htmlFor="st-price_note" className="sm:col-span-2" hint="It says nothing else about prices"><Textarea {...text("price_note")} className="min-h-16" maxLength={500} /></Field>
            <Field label="Name of the assistant" htmlFor="st-agent_name"><Input {...text("agent_name")} maxLength={40} /></Field>
            <Field label="Usual language of customers" htmlFor="st-language"><Select id="st-language" value={v.language} disabled={!admin} onChange={(l) => set("language", l ?? "Hindi")} options={languageOptions} /></Field>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Your team</CardTitle><CardDescription>Who looks after leads.</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            {v.team.map((m, i) => (
              <div key={i} className="flex gap-2">
                <Input aria-label={`Name of person ${i + 1}`} placeholder="Name" value={m.name} disabled={!admin} onChange={(e) => set("team", v.team.map((x, n) => (n === i ? { ...x, name: e.target.value } : x)))} />
                <Input aria-label={`Phone of person ${i + 1}`} placeholder="Phone" type="tel" value={m.phone} disabled={!admin} onChange={(e) => set("team", v.team.map((x, n) => (n === i ? { ...x, phone: e.target.value } : x)))} />
                <Button type="button" size="icon" variant="ghost" aria-label={`Remove ${m.name || "person"}`} disabled={!admin} onClick={() => set("team", v.team.filter((_, n) => n !== i))}><Trash2 /></Button>
              </div>
            ))}
            {admin && <Button type="button" size="sm" variant="outline" onClick={() => set("team", [...v.team, { name: "", phone: "" }])}><Plus /> Add a person</Button>}
            <Rule on={v.share_leads} disabled={!admin || !v.team.length} onChange={(x) => set("share_leads", x)} title="Share new leads fairly" text="Each new lead goes to the next person." plain />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>What happens by itself</CardTitle><CardDescription>Everything is off until you switch it on. Someone who asks to be left alone gets nothing more.</CardDescription></CardHeader>
        <CardContent className="divide-y">
          <Rule on={v.auto_call} disabled={!admin || (!v.auto_call && (!sarvam || !v.calls_declared))} onChange={(x) => set("auto_call", x)} title="Call every new lead" text={sarvam ? "The assistant asks what they need, answers simple questions and arranges a site visit." : "Connect the calling assistant first."}>
            <div className="space-y-4">
              <label className="flex items-start gap-2.5 text-[13px]">
                <Checkbox className="mt-0.5" checked={v.calls_declared} disabled={!admin} onCheckedChange={(c) => setV({ ...v, calls_declared: c === true, auto_call: c === true && v.auto_call })} />
                <span>We told our phone operator that these calls are automated. <span className="text-muted-foreground">Please check with your operator what TRAI&apos;s rules ask of you, including which number series to use. No AI calls are made without this.</span></span>
              </label>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Calls from" htmlFor="st-from"><Input id="st-from" type="time" value={v.call_from} disabled={!admin} onChange={(e) => set("call_from", e.target.value)} /></Field>
                <Field label="Until" htmlFor="st-to"><Input id="st-to" type="time" value={v.call_to} disabled={!admin} onChange={(e) => set("call_to", e.target.value)} /></Field>
                <Field label="Minutes after the enquiry" htmlFor="st-call_after_minutes"><Input {...number("call_after_minutes", 0, 1440)} /></Field>
                <Field label="Tries when nobody answers" htmlFor="st-call_tries"><Input {...number("call_tries", 1, 5)} /></Field>
                <Field label="Hours between tries" htmlFor="st-retry_hours"><Input {...number("retry_hours", 1, 72)} /></Field>
                <Field label="Calls at the same time" htmlFor="st-calls_at_once"><Input {...number("calls_at_once", 1, 50)} /></Field>
              </div>
              <Field label="On these days">
                <div className="flex flex-wrap gap-1.5">
                  {DAYS.map((d, i) => {
                    const on = v.call_days.includes(i + 1);
                    return <Button key={d} type="button" size="sm" variant={on ? "soft" : "outline"} aria-pressed={on} disabled={!admin} onClick={() => set("call_days", on ? v.call_days.filter((x) => x !== i + 1) : [...v.call_days, i + 1].sort())}>{d}</Button>;
                  })}
                </div>
              </Field>
              <Field label="An enquiry allows contact for so many days" htmlFor="st-enquiry_days" hint="Later only people who agreed to be contacted" className="max-w-xs"><Input {...number("enquiry_days", 1, 30)} /></Field>
            </div>
          </Rule>
          <Rule on={v.auto_welcome} disabled={!admin || !whatsapp} onChange={(x) => set("auto_welcome", x)} title="Welcome message on WhatsApp" text={whatsapp ? "Sent as soon as a new lead comes in." : "Connect WhatsApp first."}>
            {pickTemplate("st-wt", v.welcome_template, (x) => set("welcome_template", x))}
          </Rule>
          <Rule on={v.auto_missed} disabled={!admin || !whatsapp} onChange={(x) => set("auto_missed", x)} title="Message after a call nobody answered" text="Says that you tried to call.">
            {pickTemplate("st-mt", v.missed_template, (x) => set("missed_template", x))}
          </Rule>
          <Rule on={v.auto_visit} disabled={!admin || !whatsapp} onChange={(x) => set("auto_visit", x)} title="Reminder before a site visit" text="Sent the day before, with the time.">
            {pickTemplate("st-vt", v.visit_template, (x) => set("visit_template", x))}
          </Rule>
          <Rule on={v.auto_sequence} disabled={!admin || !whatsapp} onChange={(x) => set("auto_sequence", x)} title="Follow up when they do not answer" text="Stops as soon as they answer, talk with you on the phone or become interested.">
            <div className="space-y-2">
              {v.sequence.map((s, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2 text-[13px]">
                  <span>After</span>
                  <Input aria-label={`Days of message ${i + 1}`} type="number" min={1} max={90} className="w-20" value={s.after_days} disabled={!admin} onChange={(e) => set("sequence", v.sequence.map((x, n) => (n === i ? { ...x, after_days: Number(e.target.value) } : x)))} />
                  <span>days</span>
                  <div className="min-w-52 flex-1">{pickTemplate(`st-s${i}`, s.template, (t) => set("sequence", v.sequence.map((x, n) => (n === i ? { ...x, template: t } : x))))}</div>
                  <Button type="button" size="icon" variant="ghost" aria-label={`Remove message ${i + 1}`} disabled={!admin} onClick={() => set("sequence", v.sequence.filter((_, n) => n !== i))}><Trash2 /></Button>
                </div>
              ))}
              {admin && v.sequence.length < 8 && <Button type="button" size="xs" variant="ghost" onClick={() => set("sequence", [...v.sequence, { after_days: (v.sequence.at(-1)?.after_days ?? 0) + 3, template: null }])}><Plus /> Add a message</Button>}
            </div>
          </Rule>
        </CardContent>
      </Card>
      {admin && dirty && (
        <div className="sticky bottom-4 z-20 ml-auto flex w-fit items-center gap-2 rounded-xl border bg-popover p-2 pl-4 shadow-xl">
          <span className="text-[13px]">Not saved yet</span>
          <Button type="button" size="sm" variant="ghost" onClick={() => setV(start)}>Discard</Button>
          <Button type="submit" size="sm" loading={save.isPending}>Save settings</Button>
        </div>
      )}
    </form>
  );
}

function Rule({ on, onChange, title, text, disabled, plain, children }: { on: boolean; onChange: (x: boolean) => void; title: string; text: string; disabled?: boolean; plain?: boolean; children?: React.ReactNode }) {
  const id = React.useId();
  const [open, setOpen] = React.useState(false);
  const shown = on || open;
  return (
    <div className={plain ? "pt-1" : "py-4 first:pt-0 last:pb-0"}>
      <div className="flex items-start gap-3">
        <Switch id={id} checked={on} disabled={disabled} onCheckedChange={onChange} className="mt-0.5" />
        <label htmlFor={id} className="min-w-0 flex-1 text-sm"><span className="font-medium">{title}</span><span className="block text-[13px] text-muted-foreground">{text}</span></label>
        {children && !on && <Button type="button" size="xs" variant="ghost" aria-expanded={shown} onClick={() => setOpen(!open)}>Details <ChevronDown className={cn("transition-transform", shown && "rotate-180")} /></Button>}
      </div>
      {children && shown && <div className="mt-4 sm:pl-12">{children}</div>}
    </div>
  );
}

function Website({ conn }: { conn: Connections }) {
  const a = conn.addresses!;
  const form = `<form action="${a.website}" method="post">\n  <input name="name" placeholder="Your name" required>\n  <input name="phone" type="tel" placeholder="Phone" required>\n  <input name="city" placeholder="City">\n  <textarea name="requirement" placeholder="What do you want to build?"></textarea>\n  <label><input type="checkbox" name="consent" value="yes"> You may call and message me</label>\n  <button>Send</button>\n</form>`;
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><Globe className="size-4" /> Leads from your website</CardTitle><CardDescription>Give this to whoever looks after your website.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        {!conn.public && <Callout tone="warning">This server has no public internet address yet, so your website cannot reach it.</Callout>}
        <CopyLine label="Address for the contact form" value={a.website} />
        <Field label="A ready form" aside={<Button type="button" size="xs" variant="outline" onClick={() => copy(form, "Form copied")}><Copy /> Copy</Button>}>
          <pre className="max-h-52 overflow-auto rounded-lg border bg-muted/50 p-3 text-xs">{form}</pre>
        </Field>
        <details className="text-[13px]">
          <summary className="cursor-pointer font-medium">Forms in Google ads, within seconds</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2"><CopyLine label="Webhook address" value={a.google} /><CopyLine label="Key" value={a.google_key} /></div>
        </details>
      </CardContent>
    </Card>
  );
}
