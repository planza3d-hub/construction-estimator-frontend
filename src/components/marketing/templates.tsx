"use client";
import * as React from "react";
import Link from "next/link";
import { useMutation } from "@tanstack/react-query";
import { Check, Copy, CopyPlus, FileText, Languages, MoreHorizontal, PencilLine, Plus, Search, Send, Sparkles, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { may, useAuth } from "@/lib/auth";
import { marketing } from "@/lib/marketing/api";
import { useAct, useConnections, useMarketingSettings, useOverview, useTemplates } from "@/lib/marketing/hooks";
import type { Channel, Template, TemplateDraft } from "@/lib/marketing/types";
import { CHANNELS, LANGUAGES, MOMENTS, TEMPLATE_STATUS, languageName, languageOptions } from "@/lib/marketing/words";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Card } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { FieldText, copy } from "./bits";

const draftOf = (t: Template): TemplateDraft => ({
  id: t.id, channel: t.channel, moment: t.moment, title: t.title, language: t.language, body: t.body, buttons: t.buttons,
  name: t.name ?? undefined, category: t.category ?? undefined, subject: t.subject ?? undefined, footer: t.footer ?? undefined,
});
const blank = (channel: Channel, language: string): TemplateDraft => ({
  channel, language, moment: "other", title: "", body: "", buttons: [], subject: "", footer: "", category: channel === "whatsapp" ? "MARKETING" : "",
});
const usable = (t: Template) => t.status === "DRAFT" || t.status === "REJECTED";

export function TemplatesPage() {
  const edit = may(useAuth().user, "marketing");
  const q = useTemplates();
  const company = useMarketingSettings().data?.company;
  const connected = useConnections().data?.accounts.whatsapp?.status === "connected";
  const writer = useOverview(30).data?.writer;
  const [channel, setChannel] = React.useState<Channel>("whatsapp");
  const [moment, setMoment] = React.useState<string | null>(null);
  const [lang, setLang] = React.useState<string | null>(null);
  const [text, setText] = React.useState("");
  const [open, setOpen] = React.useState<TemplateDraft | null>(null);
  const [writing, setWriting] = React.useState<{ base?: Template } | null>(null);
  const [erase, setErase] = React.useState<Template | null>(null);
  const submit = useAct((id: string) => marketing.submitTemplate(id), { done: (r) => (r.status === "APPROVED" ? "WhatsApp approved it" : "Sent to WhatsApp for approval") });
  const remove = useAct((id: string) => marketing.deleteTemplate(id), { done: "Text deleted", then: () => setErase(null) });

  if (q.isError) return <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>;
  const all = q.data?.templates ?? [];
  const here = all.filter((t) => t.channel === channel);
  const moments = Object.keys(MOMENTS).filter((m) => here.some((t) => t.moment === m));
  const langs = [...new Set(here.map((t) => t.language))];
  const rows = here.filter(
    (t) => (!moment || t.moment === moment) && (!lang || t.language === lang) && `${t.title} ${t.body} ${t.subject ?? ""}`.toLowerCase().includes(text.trim().toLowerCase()),
  );
  const reset = (c: Channel) => {
    setChannel(c);
    setMoment(null);
    setLang(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented aria-label="Kind of text" value={channel} onChange={reset} className="max-w-full overflow-x-auto [scrollbar-width:none] [&_button]:shrink-0 [&_button]:whitespace-nowrap" options={CHANNELS.map((c) => ({ value: c.id, label: c.label }))} />
        {edit && (
          <div className="ml-auto flex gap-2">
            {writer && <Button variant="outline" onClick={() => setWriting({})}><Sparkles /> Write with Claude</Button>}
            <Button onClick={() => setOpen(blank(channel, lang ?? "en"))}><Plus /> New text</Button>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Search texts" placeholder="Search the texts" value={text} onChange={(e) => setText(e.target.value)} className="pl-9" />
        </div>
        {moments.length > 1 && <Select aria-label="Occasion" className="w-44" value={moment} onChange={setMoment} allowNone noneLabel="All occasions" options={moments.map((m) => ({ value: m, label: MOMENTS[m] }))} />}
        {langs.length > 1 && <Select aria-label="Language" className="w-40" value={lang} onChange={setLang} allowNone noneLabel="All languages" options={langs.map((l) => ({ value: l, label: languageName(l) }))} />}
      </div>
      {channel === "whatsapp" && (
        <p className="text-[13px] text-muted-foreground">
          From your own WhatsApp you can use every text at once. To send them automatically or to many people, WhatsApp has to approve them first{connected ? ": press \"Send for approval\"." : <>. <Link href="/marketing/setup" className="underline underline-offset-2">Connect WhatsApp</Link> for that.</>}
        </p>
      )}
      {company === "" && <Callout action={<Button size="sm" variant="outline" asChild><Link href="/marketing/setup">Add it</Link></Button>}>Your company name is not set yet, so it stays empty in the texts.</Callout>}

      {q.isPending ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[1, 2, 3, 4, 5, 6].map((i) => <Skeleton key={i} className="h-64" />)}</div>
      ) : !rows.length ? (
        <Card><EmptyState icon={<FileText />} title="No text found" action={edit && <Button variant="outline" onClick={() => setOpen(blank(channel, "en"))}><Plus /> New text</Button>} /></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {rows.map((t) => {
            const st = TEMPLATE_STATUS[t.status] ?? { label: t.status, variant: "neutral" as const };
            return (
              <Card key={t.id} className="flex flex-col p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold">{t.title}</h3>
                    <p className="mt-0.5 text-xs text-muted-foreground">{MOMENTS[t.moment] ?? t.moment} · {languageName(t.language)}{t.category && ` · ${t.category === "MARKETING" ? "Marketing" : "Service"}`}</p>
                  </div>
                  {edit && (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild><Button size="icon-sm" variant="ghost" aria-label={`More for ${t.title}`} className="-mr-2 -mt-1"><MoreHorizontal /></Button></DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {(t.channel !== "whatsapp" || usable(t)) && <DropdownMenuItem onSelect={() => setOpen(draftOf(t))}><PencilLine /> Edit</DropdownMenuItem>}
                        <DropdownMenuItem onSelect={() => setOpen({ ...draftOf(t), id: undefined, name: undefined, title: `${t.title} (copy)`.slice(0, 120) })}><CopyPlus /> Make a copy</DropdownMenuItem>
                        {writer && <DropdownMenuItem onSelect={() => setWriting({ base: t })}><Languages /> Translate or rewrite</DropdownMenuItem>}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem destructive onSelect={() => setErase(t)}><Trash2 /> Delete</DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  )}
                </div>
                <div className={cn("mt-4 flex-1 rounded-xl p-4 text-[13px]", t.channel === "whatsapp" ? "bg-success-soft/60" : "bg-muted/60")}>
                  {t.subject && <p className="mb-2 font-medium"><FieldText text={t.subject} /></p>}
                  <FieldText text={t.body} />
                  {t.footer && <p className="mt-2 text-xs text-muted-foreground">{t.footer}</p>}
                  {t.buttons.length > 0 && <div className="mt-3 flex flex-wrap gap-1.5">{t.buttons.map((b) => <span key={b} className="rounded-md border bg-card px-2 py-1 text-xs">{b}</span>)}</div>}
                </div>
                {t.reason && <p className="mt-2 text-xs text-danger-soft-foreground">WhatsApp&apos;s reason: {t.reason}</p>}
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <Button size="sm" variant="outline" onClick={() => copy([t.subject, t.body].filter(Boolean).join("\n\n"), "Text copied")}><Copy /> Copy</Button>
                  {t.channel === "whatsapp" && (
                    <>
                      {edit && connected && usable(t) && <Button size="sm" variant="outline" loading={submit.isPending && submit.variables === t.id} onClick={() => submit.mutate(t.id)}><Send /> Send for approval</Button>}
                      {t.status !== "DRAFT" && <Badge variant={st.variant} dot className="ml-auto">{st.label}</Badge>}
                    </>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
      {open && <Editor start={open} fields={q.data?.fields ?? []} onClose={() => setOpen(null)} />}
      {writing && <Writer channel={writing.base?.channel ?? channel} base={writing.base} onClose={() => setWriting(null)} onTake={(d) => { setWriting(null); setOpen(d); }} />}
      <ConfirmDialog
        open={!!erase}
        onOpenChange={(o) => !o && setErase(null)}
        destructive
        title={`Delete "${erase?.title}"?`}
        description={erase && !usable(erase) && erase.channel === "whatsapp" ? "It disappears from your list. It stays in your WhatsApp account until you delete it there." : "This text is removed from your list."}
        confirmLabel="Delete"
        loading={remove.isPending}
        onConfirm={() => erase && remove.mutate(erase.id)}
      />
    </div>
  );
}

function Editor({ start, fields, onClose }: { start: TemplateDraft; fields: { name: string; example: string }[]; onClose: () => void }) {
  const [v, setV] = React.useState(start);
  const box = React.useRef<HTMLTextAreaElement>(null);
  const save = useAct(() => marketing.saveTemplate({ ...v, buttons: v.buttons.filter((b) => b.trim()) }), { done: "Text saved", then: onClose });
  const wa = v.channel === "whatsapp";
  const put = (name: string) => {
    const el = box.current;
    const [a, b] = el ? [el.selectionStart, el.selectionEnd] : [v.body.length, v.body.length];
    const mark = `{{${name}}}`;
    setV({ ...v, body: v.body.slice(0, a) + mark + v.body.slice(b) });
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(a + mark.length, a + mark.length);
    });
  };
  const example = (s: string) => s.replace(/\{\{\s*(\w+)\s*\}\}/g, (all, f) => fields.find((x) => x.name === f)?.example ?? all);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <DialogTitle>{start.id ? "Edit the text" : "New text"}</DialogTitle>
          <DialogDescription>Fields like the name are filled in for each person.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(undefined); }}>
          <div className="grid gap-6 md:grid-cols-[1fr_300px]">
            <div className="min-w-0 space-y-4">
              <Field label="Title" htmlFor="te-t" hint="Only your team sees it"><Input id="te-t" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} required maxLength={120} /></Field>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Occasion" htmlFor="te-m"><Select id="te-m" value={v.moment} onChange={(m) => setV({ ...v, moment: m ?? "other" })} options={Object.entries(MOMENTS).map(([value, label]) => ({ value, label }))} /></Field>
                <Field label="Language" htmlFor="te-l"><Select id="te-l" value={v.language} onChange={(l) => setV({ ...v, language: l ?? "en" })} options={LANGUAGES.map((l) => ({ value: l.code, label: l.name }))} /></Field>
                {wa && <Field label="Kind" htmlFor="te-c"><Select id="te-c" value={v.category} onChange={(c) => setV({ ...v, category: c ?? "MARKETING" })} options={[{ value: "MARKETING", label: "Marketing" }, { value: "UTILITY", label: "Service" }]} /></Field>}
              </div>
              {(v.channel === "email" || v.channel === "ad" || v.channel === "video") && (
                <Field label={v.channel === "email" ? "Subject" : "Headline"} htmlFor="te-s"><Input id="te-s" value={v.subject} onChange={(e) => setV({ ...v, subject: e.target.value })} maxLength={200} /></Field>
              )}
              <Field label="Text" htmlFor="te-b" aside={<span className={cn("tabular text-xs text-muted-foreground", wa && v.body.length > 1024 && "text-danger")}>{v.body.length}{wa && " of 1024"}</span>}>
                <Textarea id="te-b" ref={box} value={v.body} onChange={(e) => setV({ ...v, body: e.target.value })} className="min-h-48" required maxLength={5000} />
              </Field>
              <div className="flex flex-wrap gap-1.5">
                {fields.map((f) => <Button key={f.name} type="button" size="xs" variant="soft" title={`e.g. ${f.example}`} onClick={() => put(f.name)}><Plus /> {f.name.replace(/_/g, " ")}</Button>)}
              </div>
              {wa && (
                <>
                  <Field label="Small last line" htmlFor="te-f" optional><Input id="te-f" value={v.footer} onChange={(e) => setV({ ...v, footer: e.target.value })} maxLength={60} /></Field>
                  <Field label="Answer buttons" optional>
                    <div className="space-y-2">
                      {v.buttons.map((b, i) => (
                        <div key={i} className="flex gap-2">
                          <Input aria-label={`Button ${i + 1}`} value={b} maxLength={25} onChange={(e) => setV({ ...v, buttons: v.buttons.map((x, n) => (n === i ? e.target.value : x)) })} />
                          <Button type="button" size="icon" variant="ghost" aria-label={`Remove button ${i + 1}`} onClick={() => setV({ ...v, buttons: v.buttons.filter((_, n) => n !== i) })}><X /></Button>
                        </div>
                      ))}
                      {v.buttons.length < 3 && <Button type="button" size="xs" variant="ghost" onClick={() => setV({ ...v, buttons: [...v.buttons, ""] })}><Plus /> Add a button</Button>}
                    </div>
                  </Field>
                </>
              )}
            </div>
            <div className="min-w-0">
              <p className="mb-1.5 text-[13px] font-medium">How it looks</p>
              <div className={cn("whitespace-pre-wrap break-words rounded-xl p-4 text-[13px]", wa ? "bg-success-soft/60" : "bg-muted/60")}>
                {v.subject && <p className="mb-2 font-medium">{example(v.subject)}</p>}
                {example(v.body) || <span className="text-muted-foreground">Your text appears here.</span>}
                {v.footer && <p className="mt-2 text-xs text-muted-foreground">{v.footer}</p>}
                {v.buttons.some((b) => b.trim()) && <div className="mt-3 space-y-1">{v.buttons.filter((b) => b.trim()).map((b, i) => <div key={i} className="rounded-md border bg-card py-1.5 text-center text-xs font-medium">{b}</div>)}</div>}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>Cancel</Button>
            <Button type="submit" loading={save.isPending}>Save</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Three versions from a short wish, or an existing text in another language. */
function Writer({ channel, base, onClose, onTake }: { channel: Channel; base?: Template; onClose: () => void; onTake: (d: TemplateDraft) => void }) {
  const [kind, setKind] = React.useState<Channel>(channel);
  const [about, setAbout] = React.useState("");
  const [language, setLanguage] = React.useState(base?.language === "en" ? "Hindi" : "English");
  const go = useMutation({ mutationFn: () => marketing.write({ channel: kind, about, language, base: base?.body }), onError: (e) => toast.error(errorMessage(e)) });
  const code = LANGUAGES.find((l) => l.name === language)?.code ?? "en";
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{base ? `Translate or rewrite "${base.title}"` : "Write with Claude"}</DialogTitle>
          <DialogDescription>You get a few versions to choose from and can change every word before you save.</DialogDescription>
        </DialogHeader>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); go.mutate(); }}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Kind of text" htmlFor="wr-k"><Select id="wr-k" value={kind} disabled={!!base} onChange={(k) => setKind((k ?? "whatsapp") as Channel)} options={CHANNELS.map((c) => ({ value: c.id, label: c.label }))} /></Field>
            <Field label="Language" htmlFor="wr-l"><Select id="wr-l" value={language} onChange={(l) => setLanguage(l ?? "English")} options={languageOptions} /></Field>
          </div>
          <Field label={base ? "What should change?" : "What is it for?"} htmlFor="wr-a" optional={!!base}>
            <Textarea id="wr-a" value={about} onChange={(e) => setAbout(e.target.value)} required={!base} maxLength={2000} placeholder={base ? "e.g. shorter and warmer; empty means only translate" : "e.g. Diwali greeting to people who asked about a house, with a free first drawing until 15 November"} />
          </Field>
          <div className="flex justify-end"><Button type="submit" loading={go.isPending}>{!go.isPending && <Sparkles />} {go.data ? "Write again" : "Write"}</Button></div>
        </form>
        {go.data && (
          <div className="space-y-3">
            {go.data.drafts.map((d, i) => (
              <div key={i} className="rounded-xl border p-4 text-[13px]">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-medium">{d.title}</p>
                  <Button size="sm" variant="outline" onClick={() => onTake({ ...blank(kind, code), moment: base?.moment ?? "other", category: base?.category ?? (kind === "whatsapp" ? "MARKETING" : ""), title: d.title.slice(0, 120), subject: d.subject, body: d.body })}><Check /> Use this</Button>
                </div>
                {d.subject && <p className="mt-2 font-medium text-muted-foreground"><FieldText text={d.subject} /></p>}
                <p className="mt-2"><FieldText text={d.body} /></p>
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
