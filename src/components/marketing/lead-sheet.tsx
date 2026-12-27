"use client";
import * as React from "react";
import Link from "next/link";
import {
  Ban, Bell, Bot, CalendarCheck, FilePlus2, Inbox, Mail, MessageCircle, MoreHorizontal, PencilLine, Phone, PhoneCall, ArrowRightLeft, StickyNote, Trash2,
} from "lucide-react";
import { useProjects } from "@/hooks/queries";
import { may, useAuth } from "@/lib/auth";
import { formatDateTime, formatINR, formatRelative } from "@/lib/format";
import { marketing } from "@/lib/marketing/api";
import { useAct, useChangeLead, useLead, useMarketingSettings, useNow } from "@/lib/marketing/hooks";
import type { LeadChange, LeadDetail, Stage } from "@/lib/marketing/types";
import { STAGES, fromLocalInput, isOverdue, languageOptions, phoneText, toLocalInput } from "@/lib/marketing/words";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/combobox";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field } from "@/components/ui/field";
import { Input, Textarea } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CallBadge, CallNotes } from "./call-notes";
import { ChatThread } from "./chat";
import { ScoreBadge, SourceName } from "./bits";
import { CallDialog, TextDialog } from "./lead-actions";

const LOST = ["Too expensive", "Chose another company", "Not interested", "Does not answer", "Outside our area", "Plans postponed", "Wrong number"];

/** Lost needs a reason, so that the reasons can be learnt from. */
export function LostDialog({ name, open, onOpenChange, onSave, loading }: { name: string; open: boolean; onOpenChange: (o: boolean) => void; onSave: (reason: string) => void; loading?: boolean }) {
  const [why, setWhy] = React.useState("");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Why was {name} lost?</DialogTitle></DialogHeader>
        <div className="flex flex-wrap gap-2">
          {LOST.map((r) => <Button key={r} size="sm" variant={why === r ? "soft" : "outline"} aria-pressed={why === r} onClick={() => setWhy(r)}>{r}</Button>)}
        </div>
        <Input aria-label="Reason" placeholder="Or in your own words" value={why} onChange={(e) => setWhy(e.target.value)} maxLength={200} />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button loading={loading} disabled={!why.trim()} onClick={() => onSave(why.trim())}>Move to Lost</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const ICON: Record<string, React.ReactNode> = {
  enquiry: <Inbox />, note: <StickyNote />, stage: <ArrowRightLeft />, call: <PhoneCall />, message: <MessageCircle />, follow_up: <CalendarCheck />, change: <PencilLine />,
};

export function LeadSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const q = useLead(id);
  return (
    <Sheet open={!!id} onOpenChange={(o) => !o && onClose()}>
      <SheetContent className="sm:max-w-2xl" aria-describedby={undefined}>
        {q.isError ? (
          <><SheetTitle className="sr-only">Lead</SheetTitle><ErrorState error={q.error} title="This lead could not be opened" onRetry={() => q.refetch()} /></>
        ) : q.data ? (
          <Inside key={q.data.id} lead={q.data} onClose={onClose} />
        ) : (
          <div className="space-y-4 p-6"><SheetTitle className="sr-only">Loading</SheetTitle><Skeleton className="h-7 w-48" /><Skeleton className="h-24" /><Skeleton className="h-64" /></div>
        )}
      </SheetContent>
    </Sheet>
  );
}

function Inside({ lead, onClose }: { lead: LeadDetail; onClose: () => void }) {
  const edit = may(useAuth().user, "marketing");
  const now = useNow();
  const [calling, setCalling] = React.useState(false);
  const [writing, setWriting] = React.useState<"whatsapp" | "email" | "sms" | null>(null);
  const [lost, setLost] = React.useState(false);
  const [erase, setErase] = React.useState(false);
  const change = useChangeLead();
  const save = (c: LeadChange) => change.mutate({ id: lead.id, change: c });
  const remove = useAct(() => marketing.deleteLead(lead.id), { done: "Lead deleted", then: onClose });
  const seen = useAct(() => marketing.read(lead.id));
  const [tab, setTab] = React.useState(lead.unread ? "chat" : "story");
  // an open chat counts as read, also when a new message comes in
  const { mutate: markSeen } = seen;
  const unseen = tab === "chat" && lead.unread && edit;
  React.useEffect(() => {
    if (unseen) markSeen(undefined);
  }, [unseen, markSeen]);

  return (
    <>
      <div className="space-y-4 border-b p-5 pr-12 sm:p-6 sm:pr-12">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <SheetTitle className="text-lg">{lead.name}</SheetTitle>
            <ScoreBadge lead={lead} />
            {lead.do_not_contact && <Badge variant="danger"><Ban /> Do not contact</Badge>}
          </div>
          <SheetDescription asChild>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
              <span className="tabular">{phoneText(lead.phone)}</span>
              {lead.city && <span>{lead.city}</span>}
              <SourceName source={lead.source} />
              <span>{formatRelative(lead.enquired_at, now)}</span>
            </div>
          </SheetDescription>
          {lead.requirement && <p className="mt-2 text-sm">{lead.requirement}{lead.budget ? <span className="text-muted-foreground"> · budget {formatINR(lead.budget)}</span> : null}</p>}
        </div>
        {edit && (
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" onClick={() => setCalling(true)} disabled={!lead.phone || lead.do_not_contact}><Bot /> AI call</Button>
            {lead.phone && !lead.sample && !lead.do_not_contact ? (
              <Button size="sm" variant="outline" asChild><a href={`tel:${lead.phone}`}><Phone /> Call myself</a></Button>
            ) : (
              <Button size="sm" variant="outline" disabled><Phone /> Call myself</Button>
            )}
            <Button size="sm" variant="outline" onClick={() => setWriting("whatsapp")} disabled={!lead.phone || lead.do_not_contact}><MessageCircle /> WhatsApp</Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button size="icon-sm" variant="ghost" aria-label="More"><MoreHorizontal /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem disabled={!lead.email || lead.do_not_contact} onSelect={() => setWriting("email")}><Mail /> Write an email</DropdownMenuItem>
                <DropdownMenuItem disabled={!lead.phone || lead.do_not_contact} onSelect={() => setWriting("sms")}><MessageCircle /> Write an SMS</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => save({ do_not_contact: !lead.do_not_contact })}><Ban /> {lead.do_not_contact ? "May be contacted again" : "Do not contact any more"}</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem destructive onSelect={() => setErase(true)}><Trash2 /> Delete this person</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        )}
        <div className="flex gap-1 overflow-x-auto rounded-lg bg-muted p-1 [scrollbar-width:none]" role="group" aria-label="Stage">
          {STAGES.map((s) => (
            <button
              key={s.id}
              type="button"
              title={s.hint}
              aria-pressed={lead.stage === s.id}
              disabled={!edit || change.isPending}
              onClick={() => (s.id === "lost" ? setLost(true) : s.id !== lead.stage && save({ stage: s.id }))}
              className={cn(
                "h-7 flex-1 shrink-0 whitespace-nowrap rounded-md px-2 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                lead.stage === s.id ? (s.id === "lost" ? "bg-danger-soft text-danger-soft-foreground" : s.id === "won" ? "bg-success-soft text-success-soft-foreground" : "bg-card shadow-sm") : "text-muted-foreground hover:text-foreground",
              )}
            >
              {s.label}
            </button>
          ))}
        </div>
        {lead.stage === "lost" && lead.lost_reason && <p className="text-[13px] text-muted-foreground">Reason: {lead.lost_reason}</p>}
      </div>

      <Tabs value={tab} onValueChange={setTab} className="flex min-h-0 flex-1 flex-col">
        <TabsList className="mx-5 mt-4 self-start sm:mx-6">
          <TabsTrigger value="story">Story</TabsTrigger>
          <TabsTrigger value="chat">Chat{lead.unread && <span className="size-2 rounded-full bg-danger" aria-label="new message" />}</TabsTrigger>
          <TabsTrigger value="calls">Calls{lead.calls.length > 0 && <span className="tabular text-muted-foreground">{lead.calls.length}</span>}</TabsTrigger>
          <TabsTrigger value="details">Details</TabsTrigger>
        </TabsList>
        <TabsContent value="story" className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6"><Story lead={lead} edit={edit} save={save} now={now} /></TabsContent>
        <TabsContent value="chat" className="mt-4 flex min-h-0 flex-1 flex-col border-t"><ChatThread lead={lead} editable={edit} className="flex-1" /></TabsContent>
        <TabsContent value="calls" className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5 sm:p-6">
          {!lead.calls.length && <p className="py-8 text-center text-[13px] text-muted-foreground">The assistant has not called yet.</p>}
          {lead.calls.map((c, i) => (
            <details key={c.id} open={i === 0} className="group rounded-xl border">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-4 text-[13px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <CallBadge call={c} /><span className="text-muted-foreground">{formatDateTime(c.started_at ?? c.due_at)}</span>
              </summary>
              <div className="border-t p-4"><CallNotes id={c.id} editable={edit} /></div>
            </details>
          ))}
        </TabsContent>
        <TabsContent value="details" className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-6"><Details lead={lead} edit={edit} /></TabsContent>
      </Tabs>

      <CallDialog title={`Let the assistant call ${lead.name}`} leads={[lead.id]} open={calling} onOpenChange={setCalling} />
      {writing && <TextDialog key={writing} lead={lead} channel={writing} open onOpenChange={(o) => !o && setWriting(null)} />}
      <LostDialog name={lead.name} open={lost} onOpenChange={setLost} loading={change.isPending} onSave={(r) => change.mutate({ id: lead.id, change: { stage: "lost", lost_reason: r } }, { onSuccess: () => setLost(false) })} />
      <ConfirmDialog open={erase} onOpenChange={setErase} destructive title={`Delete ${lead.name}?`} description="The person, all notes, chats and call notes are deleted for good. This cannot be undone." confirmLabel="Delete for good" loading={remove.isPending} onConfirm={() => remove.mutate(undefined)} />
    </>
  );
}

/** Next step on top, then everything that happened, newest first. */
function Story({ lead, edit, save, now }: { lead: LeadDetail; edit: boolean; save: (c: LeadChange) => void; now: number }) {
  const [note, setNote] = React.useState("");
  const [spoke, setSpoke] = React.useState(false);
  const [at, setAt] = React.useState(toLocalInput(lead.follow_up_at));
  const [what, setWhat] = React.useState(lead.follow_up_note ?? "");
  const add = useAct(() => marketing.note(lead.id, note, spoke ? "call" : "note"), { done: "Note saved", then: () => { setNote(""); setSpoke(false); } });
  const late = isOverdue(lead, now);
  const changed = at !== toLocalInput(lead.follow_up_at) || what !== (lead.follow_up_note ?? "");
  const quick = (days: number) => {
    const d = new Date();
    d.setDate(d.getDate() + days);
    d.setHours(11, 0, 0, 0);
    setAt(toLocalInput(d.toISOString()));
  };
  return (
    <div className="space-y-6">
      {lead.blocked && !lead.sample && <Callout tone="warning">{lead.blocked}</Callout>}
      <section className={cn("rounded-xl border p-4", late && "border-danger/40 bg-danger-soft/40")}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-sm font-medium"><Bell className="size-4" /> Next step {late && <Badge variant="danger">Overdue</Badge>}</p>
          {edit && lead.follow_up_at && <Button size="xs" variant="ghost" onClick={() => { save({ follow_up_at: null, follow_up_note: null }); setAt(""); setWhat(""); }}>Done</Button>}
        </div>
        {edit ? (
          <div className="mt-3 space-y-2">
            <div className="grid gap-2 sm:grid-cols-[1fr_200px]">
              <Input aria-label="What to do" placeholder="e.g. Send the first estimate" value={what} onChange={(e) => setWhat(e.target.value)} maxLength={300} />
              <Input aria-label="When" type="datetime-local" value={at} onChange={(e) => setAt(e.target.value)} />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button size="xs" variant="secondary" onClick={() => quick(1)}>Tomorrow</Button>
              <Button size="xs" variant="secondary" onClick={() => quick(3)}>In 3 days</Button>
              <Button size="xs" variant="secondary" onClick={() => quick(7)}>In a week</Button>
              {changed && <Button size="xs" className="ml-auto" disabled={!at} onClick={() => save({ follow_up_at: fromLocalInput(at), follow_up_note: what || null })}>Save</Button>}
            </div>
          </div>
        ) : (
          <p className="mt-2 text-[13px] text-muted-foreground">{lead.follow_up_at ? `${lead.follow_up_note ?? "Follow up"}, ${formatDateTime(lead.follow_up_at)}` : "Nothing planned"}</p>
        )}
      </section>
      {edit && (
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); if (note.trim()) add.mutate(undefined); }}>
          <Textarea aria-label="Note" placeholder="Write a note about this customer…" value={note} onChange={(e) => setNote(e.target.value)} maxLength={4000} />
          {note.trim() && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 text-[13px]"><Checkbox checked={spoke} onCheckedChange={(c) => setSpoke(c === true)} /> I spoke with them</label>
              <Button size="sm" type="submit" loading={add.isPending}>Save note</Button>
            </div>
          )}
        </form>
      )}
      <ol className="space-y-4">
        {lead.activities.map((a) => (
          <li key={a.id} className="flex gap-3 text-[13px]">
            <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-3.5">{ICON[a.kind] ?? <StickyNote />}</span>
            <div className="min-w-0 pt-0.5">
              <p className="whitespace-pre-wrap break-words">{a.text}</p>
              <p className="mt-0.5 text-xs text-muted-foreground">{formatDateTime(a.created_at)}{a.actor ? ` · ${a.actor}` : ""}</p>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function Details({ lead, edit }: { lead: LeadDetail; edit: boolean }) {
  const team = useMarketingSettings().data?.team ?? [];
  const projects = useProjects();
  const start = {
    name: lead.name, phone: lead.phone ?? "", email: lead.email ?? "", city: lead.city ?? "", requirement: lead.requirement ?? "",
    budget: lead.budget?.toString() ?? "", deal_value: lead.deal_value?.toString() ?? "", owner: lead.owner, language: lead.language, consent: lead.consent,
    visit: toLocalInput(lead.site_visit_at), project_id: lead.project_id,
  };
  const [v, setV] = React.useState(start);
  const change = useChangeLead("Saved");
  const text = (k: "name" | "phone" | "email" | "city" | "requirement" | "budget" | "deal_value" | "visit") => ({ id: `ld-${k}`, value: v[k], disabled: !edit, onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setV({ ...v, [k]: e.target.value }) });
  const dirty = JSON.stringify(v) !== JSON.stringify(start);
  const amount = (s: string) => (s.trim() ? Number(s.replace(/[,\s₹]/g, "")) : null);
  const badMoney = [v.budget, v.deal_value].some((s) => Number.isNaN(amount(s)));
  const owners = [...new Set([...team.map((m) => m.name), ...(lead.owner ? [lead.owner] : [])])];
  const project = projects.data?.find((p) => p.id === v.project_id);
  const answers = Object.entries(lead.answers).filter(([, a]) => a !== null && a !== "");
  return (
    <form
      className="space-y-6"
      onSubmit={(e) => {
        e.preventDefault();
        const stage: { stage?: Stage } = v.visit && v.visit !== start.visit && ["new", "contacted", "qualified"].includes(lead.stage) ? { stage: "site_visit" } : {};
        change.mutate({
          id: lead.id,
          change: {
            name: v.name, ...(v.phone !== start.phone ? { phone: v.phone || null } : {}), email: v.email || null, city: v.city || null, requirement: v.requirement || null,
            budget: amount(v.budget), deal_value: amount(v.deal_value), owner: v.owner, language: v.language, consent: v.consent, project_id: v.project_id, site_visit_at: fromLocalInput(v.visit), ...stage,
          },
        });
      }}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="ld-name"><Input {...text("name")} required maxLength={120} /></Field>
        <Field label="Phone" htmlFor="ld-phone"><Input {...text("phone")} type="tel" /></Field>
        <Field label="Email" htmlFor="ld-email"><Input {...text("email")} type="email" /></Field>
        <Field label="City" htmlFor="ld-city"><Input {...text("city")} /></Field>
        <Field label="What they need" htmlFor="ld-requirement" className="sm:col-span-2"><Textarea {...text("requirement")} className="min-h-16" maxLength={500} /></Field>
        <Field label="Their budget (₹)" htmlFor="ld-budget" hint={amount(v.budget) ? formatINR(amount(v.budget)) : undefined}><Input {...text("budget")} inputMode="numeric" /></Field>
        <Field label="Value of the order (₹)" htmlFor="ld-deal_value" hint={amount(v.deal_value) ? formatINR(amount(v.deal_value)) : project?.latest_total ? <button type="button" className="underline underline-offset-2" onClick={() => setV({ ...v, deal_value: String(Math.round(Number(project.latest_total))) })}>Use the estimate: {formatINR(project.latest_total)}</button> : "What you quoted or sold"}>
          <Input {...text("deal_value")} inputMode="numeric" />
        </Field>
        <Field label="Site visit" htmlFor="ld-visit"><Input {...text("visit")} type="datetime-local" /></Field>
        <Field label="Looked after by" htmlFor="ld-owner" hint={team.length ? undefined : <>Add your team under <Link className="underline underline-offset-2" href="/marketing/setup">Set up</Link></>}>
          <Select id="ld-owner" value={v.owner} onChange={(o) => setV({ ...v, owner: o })} allowNone noneLabel="Nobody yet" disabled={!edit} options={owners.map((o) => ({ value: o, label: o }))} />
        </Field>
        <Field label="Speaks" htmlFor="ld-lang"><Select id="ld-lang" value={v.language} onChange={(l) => setV({ ...v, language: l ?? "Hindi" })} disabled={!edit} options={languageOptions} /></Field>
        <Field label="Project" hint={v.project_id ? <Link className="inline-flex items-center gap-1 underline underline-offset-2" href={`/projects/${v.project_id}`}>Open the project</Link> : <Link className="inline-flex items-center gap-1 underline underline-offset-2" href={`/projects?new=1&lead=${lead.id}`}><FilePlus2 className="size-3" /> Start a project for them</Link>}>
          <Combobox items={(projects.data ?? []).map((p) => ({ value: p.id, label: p.client_name ? `${p.name} · ${p.client_name}` : p.name }))} value={v.project_id} onChange={(p) => setV({ ...v, project_id: p })} placeholder="Link a project" searchPlaceholder="Search projects…" disabled={!edit} />
        </Field>
      </div>
      <label className="flex items-start gap-2.5 text-[13px]">
        <Checkbox className="mt-0.5" checked={v.consent} disabled={!edit} onCheckedChange={(c) => setV({ ...v, consent: c === true })} />
        <span>Agreed to be contacted <span className="text-muted-foreground">also later than a few days after the enquiry</span></span>
      </label>
      {answers.length > 0 && (
        <section className="rounded-xl border p-4 text-[13px]">
          <p className="font-medium">Their answers in the form</p>
          {lead.campaign && <p className="mt-1 text-muted-foreground">Ad: {lead.campaign}</p>}
          <dl className="mt-3 space-y-2">
            {answers.map(([k, a]) => <div key={k}><dt className="text-xs text-muted-foreground">{k.replace(/_/g, " ")}</dt><dd className="break-words">{String(a).replace(/_/g, " ")}</dd></div>)}
          </dl>
        </section>
      )}
      {edit && dirty && (
        <div className="sticky bottom-0 flex justify-end gap-2 border-t bg-popover py-3">
          <Button type="button" variant="outline" onClick={() => setV(start)}>Discard</Button>
          <Button type="submit" loading={change.isPending} disabled={badMoney}>Save changes</Button>
        </div>
      )}
    </form>
  );
}
