"use client";
// The team's inbox: the list on the left, the request on the right.
import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, BellOff, Inbox, Mail, MessageCircle, Monitor, Paperclip, Phone, Search, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { useAlerts, useChange, useDesk, useTalk } from "@/hooks/help";
import { useAuth } from "@/lib/auth";
import { formatDateTime, formatRelative } from "@/lib/format";
import { help } from "@/lib/help/api";
import type { DeskRow, Impact, State, Talk } from "@/lib/help/types";
import { IMPACT_DESK, KINDS, kindOf, minutes, STATES } from "@/lib/help/words";
import { cn } from "@/lib/utils";
import { HelpTabs, StateBadge } from "./bits";
import { Loading } from "./request";
import { Messages, Reply, StarRow } from "./talk";

const VIEWS = [
  { id: "open", name: "Open" },
  { id: "new", name: "New" },
  { id: "working", name: "In progress" },
  { id: "waiting", name: "Waiting" },
  { id: "solved", name: "Solved" },
] as const;

function Line({ r, on, open }: { r: DeskRow; on: boolean; open: () => void }) {
  const Icon = kindOf(r.kind).icon;
  return (
    <li>
      <button type="button" onClick={open} aria-current={on || undefined} className={cn("relative flex w-full gap-3 px-4 py-3.5 text-left transition focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring", on ? "bg-primary-soft" : "hover:bg-accent/60")}>
        <span className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg", r.impact === "blocked" && r.state !== "solved" ? "bg-danger-soft text-danger-soft-foreground" : "bg-muted")}><Icon className="size-4" /></span>
        <span className="min-w-0 flex-1 space-y-1">
          <span className="flex items-baseline gap-2"><span className={cn("min-w-0 flex-1 truncate text-sm", r.news ? "font-semibold" : "font-medium")}>{r.title}</span><span className="shrink-0 text-xs text-muted-foreground">{formatRelative(r.updated_at)}</span></span>
          <span className="block truncate text-[13px] text-muted-foreground">{r.last ? `${r.last.by === "team" ? "You" : r.name}: ${r.last.text || (r.files ? "sent a file" : r.title)}` : r.name}</span>
          <span className="flex items-center gap-2 text-xs text-muted-foreground"><StateBadge state={r.state} team />{r.impact === "blocked" && r.state !== "solved" && <span className="font-semibold text-danger">Blocked</span>}{r.files > 0 && <span className="flex items-center gap-0.5"><Paperclip className="size-3" />{r.files}</span>}{r.stars && <StarRow n={r.stars} />}<span className="ml-auto truncate">{r.assigned_to}</span></span>
        </span>
        {r.news && <span aria-label="Not read" className="absolute left-1.5 top-1/2 size-1.5 -translate-y-1/2 rounded-full bg-danger" />}
      </button>
    </li>
  );
}

function About({ t }: { t: Talk }) {
  const c = t.context ?? {};
  const row = (k: string, v: React.ReactNode) => v ? <div><dt className="text-xs text-muted-foreground">{k}</dt><dd className="mt-0.5 break-words text-[13px]">{v}</dd></div> : null;
  return (
    <div className="space-y-6 text-sm">
      <section className="space-y-2.5">
        <h3 className="text-[13px] font-semibold">{t.name}</h3>
        {t.email && <a href={`mailto:${t.email}?subject=${encodeURIComponent(`#${t.number} ${t.title}`)}`} className="flex items-center gap-2 text-[13px] hover:underline"><Mail className="size-3.5 shrink-0 text-muted-foreground" /><span className="truncate">{t.email}</span></a>}
        {t.phone && <><a href={`tel:+${t.phone}`} className="flex items-center gap-2 text-[13px] hover:underline"><Phone className="size-3.5 text-muted-foreground" />+{t.phone}</a><a href={`https://wa.me/${t.phone}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 text-[13px] hover:underline"><MessageCircle className="size-3.5 text-muted-foreground" />Write on WhatsApp</a></>}
        {!t.signed_in && <p className="text-xs text-muted-foreground">Sent without signing in, so the name is not checked.</p>}
      </section>
      <section>
        <h3 className="mb-2.5 flex items-center gap-2 text-[13px] font-semibold"><Monitor className="size-3.5" /> Where it happened</h3>
        <dl className="space-y-2.5">
          {row("Part", t.area)}
          {row("Page", c.page && (t.signed_in && c.page.startsWith("/") ? <Link href={c.page} className="underline underline-offset-2">{c.page}</Link> : c.page))}
          {row("Browser", c.browser)}
          {row("Window", c.screen)}
          {row("Received", formatDateTime(t.created_at))}
        </dl>
      </section>
      {!!c.errors?.length && (
        <section>
          <h3 className="mb-2 text-[13px] font-semibold">Errors before the report</h3>
          <ul className="space-y-1.5">{c.errors.toReversed().map((e) => <li key={e.at + e.text} className="rounded-lg bg-muted px-2.5 py-1.5 font-mono text-[11px] leading-relaxed"><span className="text-muted-foreground">{new Date(e.at).toLocaleTimeString("en-IN")}</span><span className="block break-words">{e.text}</span></li>)}</ul>
        </section>
      )}
      {!!t.stars && <section><h3 className="mb-1.5 text-[13px] font-semibold">Rating</h3><StarRow n={t.stars} />{t.stars_note && <p className="mt-1 text-[13px]">“{t.stars_note}”</p>}</section>}
    </div>
  );
}

function Opened({ id, close }: { id: string; close: () => void }) {
  const where = React.useMemo(() => ({ id, team: true }), [id]);
  const q = useTalk(where);
  const people = useQuery({ queryKey: ["help-people"], queryFn: help.people, staleTime: 10 * 60_000 });
  const change = useChange((b: { state?: State; impact?: Impact; assignee?: string }) => help.change(id, b));
  const remove = useChange(() => help.remove(id), { done: "Deleted", then: close });
  const [sure, setSure] = React.useState(false);
  const [about, setAbout] = React.useState(false);
  const scroller = React.useRef<HTMLDivElement>(null);
  const here = !!q.data;
  // the newest message first, also when pictures above it load late
  React.useEffect(() => {
    const el = scroller.current;
    if (!here || !el) return;
    let still = true;
    const watch = new ResizeObserver(() => {
      if (still) el.scrollTop = el.scrollHeight;
    });
    [...el.children].forEach((c) => watch.observe(c));
    const stop = () => {
      still = false;
    };
    el.addEventListener("wheel", stop, { passive: true });
    el.addEventListener("pointerdown", stop);
    const t = setTimeout(stop, 4000);
    return () => {
      watch.disconnect();
      clearTimeout(t);
      el.removeEventListener("wheel", stop);
      el.removeEventListener("pointerdown", stop);
    };
  }, [here]);
  const t = q.data;
  if (!t) return <div className="p-6">{q.isError ? <ErrorState error={q.error} onRetry={() => void q.refetch()} title="This request could not be opened" /> : <Loading />}</div>;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="space-y-3 border-b px-4 py-4 sm:px-6">
        <div className="flex items-start gap-2">
          <Button variant="ghost" size="icon-sm" className="-ml-2 lg:hidden" aria-label="Back to the list" onClick={close}><ArrowLeft /></Button>
          <div className="min-w-0 flex-1"><p className="text-[13px] text-muted-foreground">{kindOf(t.kind).name} #{t.number} from {t.name}</p><h2 className="text-balance text-lg font-semibold leading-snug tracking-tight">{t.title}</h2></div>
          <Button variant="ghost" size="icon-sm" aria-label="Delete the request" onClick={() => setSure(true)}><Trash2 /></Button>
        </div>
        <div className="flex flex-wrap gap-2">
          <Select aria-label="How far it is" className="h-8 w-40" value={t.state} options={(Object.keys(STATES) as State[]).filter((s) => s !== "new" || t.state === "new").map((s) => ({ value: s, label: STATES[s].team }))} onChange={(v) => v && change.mutate({ state: v as State })} />
          <Select aria-label="Urgency" className={cn("h-8 w-28", t.impact === "blocked" && t.state !== "solved" && "border-danger text-danger")} value={t.impact} options={(Object.keys(IMPACT_DESK) as Impact[]).map((i) => ({ value: i, label: IMPACT_DESK[i] }))} onChange={(v) => v && change.mutate({ impact: v as Impact })} />
          <Select aria-label="Who takes care" className="h-8 w-40" value={t.assignee ?? null} allowNone noneLabel="Nobody yet" options={(people.data ?? (t.assignee ? [{ id: t.assignee, name: t.assigned_to }] : [])).map((p) => ({ value: p.id, label: p.name }))} onChange={(v) => change.mutate({ assignee: v ?? "" })} />
          <Button variant="outline" size="sm" className="xl:hidden" aria-expanded={about} onClick={() => setAbout(!about)}><Monitor /> Details</Button>
        </div>
      </header>
      <div className="grid min-h-0 flex-1 xl:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="flex min-h-0 flex-col">
          <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6">
            {about && <div className="mb-6 rounded-2xl border p-5 xl:hidden"><About t={t} /></div>}
            <Messages key={id} talk={t} where={where} team />
          </div>
          <div className="px-4 pb-4 sm:px-6 sm:pb-6"><Reply key={id} where={where} team name={t.name} /></div>
        </div>
        <aside className="hidden min-h-0 overflow-y-auto border-l p-5 xl:block"><About t={t} /></aside>
      </div>
      <ConfirmDialog open={sure} onOpenChange={setSure} title={`Delete request #${t.number}?`} description="The conversation and all files are deleted for good. The person can’t open it any more." confirmLabel="Delete for good" destructive loading={remove.isPending} onConfirm={() => remove.mutate(undefined)} />
    </div>
  );
}

export function Desk() {
  const { user } = useAuth();
  if (user && user.role !== "admin") return <div className="p-8"><EmptyState icon={<Inbox />} title="The inbox is for administrators" description="Your own requests are in the help center." action={<Button asChild size="sm"><Link href="/help">Open the help center</Link></Button>} /></div>;
  return <Admin />;
}

function Admin() {
  const router = useRouter();
  const open = useSearchParams().get("open");
  const [state, setState] = React.useState<string>("open");
  const [kind, setKind] = React.useState<string | null>(null);
  const [words, setWords] = React.useState("");
  const q = React.useDeferredValue(words);
  const desk = useDesk({ state, kind: kind ?? "", q });
  const alerts = useAlerts();
  const go = (id: string | null) => router.replace(id ? `/help/desk?open=${id}` : "/help/desk", { scroll: false });
  const f = desk.data?.figures;
  const counts: Record<string, number | undefined> = f ? { open: f.new + f.working + f.waiting, new: f.new, working: f.working, waiting: f.waiting, solved: f.solved } : {};
  const silent = alerts.data && !alerts.data.whatsapp && !alerts.data.email;
  return (
    <div className="flex h-[calc(100dvh-3.5rem)] min-h-0 flex-col">
      <div className={cn("flex flex-wrap items-center gap-x-6 gap-y-3 border-b px-4 py-3 sm:px-6", open && "max-lg:hidden")}>
        <HelpTabs />
        {f && (
          <dl className="ml-auto hidden items-center gap-6 text-[13px] md:flex">
            {([["Blocked", f.blocked, f.blocked > 0], ["First answer", minutes(f.first_minutes)], ["Solved this week", f.solved_week], ["Rating", f.stars === null ? "–" : `${f.stars} of 5`]] as [string, React.ReactNode, boolean?][]).map(([k, v, bad]) => <div key={k} className="flex items-baseline gap-1.5"><dt className="text-muted-foreground">{k}</dt><dd className={cn("font-semibold tabular", bad && "text-danger")}>{v}</dd></div>)}
          </dl>
        )}
      </div>
      <div className="grid min-h-0 flex-1 lg:grid-cols-[24rem_minmax(0,1fr)]">
        <section aria-label="Requests" className={cn("flex min-h-0 flex-col border-r", open && "max-lg:hidden")}>
          <div className="space-y-3 border-b p-4">
            <div className="flex gap-2">
              <div className="relative flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" /><Input aria-label="Search requests" className="pl-9" value={words} onChange={(e) => setWords(e.target.value)} placeholder="Name or number" /></div>
              <Select aria-label="Kind" className="w-32" value={kind} allowNone noneLabel="All kinds" options={KINDS.map((k) => ({ value: k.id, label: k.name }))} onChange={setKind} />
            </div>
            <div role="radiogroup" aria-label="Show" className="-mx-1 flex gap-0.5 overflow-x-auto px-1 [scrollbar-width:none]">
              {VIEWS.map((v) => <button key={v.id} type="button" role="radio" aria-checked={state === v.id} onClick={() => setState(v.id)} className={cn("h-7 shrink-0 rounded-md px-1.5 text-xs font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", state === v.id ? "bg-foreground text-background" : "text-muted-foreground hover:bg-accent")}>{v.name} <span className="tabular opacity-70">{counts[v.id]}</span></button>)}
            </div>
          </div>
          {silent && (
            <Link href="/help/alerts" className="flex items-center gap-3 border-b bg-warning-soft px-4 py-3 text-[13px] text-warning-soft-foreground transition hover:brightness-97"><BellOff className="size-4 shrink-0" /><span className="flex-1"><span className="font-semibold">Alerts are not connected yet.</span> Set up WhatsApp and email.</span></Link>
          )}
          <div className={cn("min-h-0 flex-1 overflow-y-auto transition-opacity", desk.isPlaceholderData && "opacity-60")}>
            {desk.isError ? <ErrorState compact error={desk.error} onRetry={() => void desk.refetch()} /> : !desk.data ? <div className="space-y-3 p-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div> : desk.data.list.length ? <ul className="divide-y">{desk.data.list.map((r) => <Line key={r.id} r={r} on={r.id === open} open={() => go(r.id)} />)}</ul> : <EmptyState compact className="py-16" icon={<Inbox />} title={words || kind || state !== "open" ? "Nothing found" : "Nobody is waiting"} description={words || kind || state !== "open" ? "Change the search or show other requests." : "New requests appear here by themselves."} />}
          </div>
        </section>
        <section aria-label="Request" className={cn("min-h-0", !open && "max-lg:hidden")}>
          {open ? <Opened key={open} id={open} close={() => go(null)} /> : <div className="flex h-full items-center justify-center"><EmptyState icon={<MessageCircle />} title="Choose a request" description="You see what happened, where, and can answer right here." /></div>}
        </section>
      </div>
    </div>
  );
}
