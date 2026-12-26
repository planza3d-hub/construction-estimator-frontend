"use client";
import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Bell, Bot, CalendarCheck, Columns3, Download, FileUp, List, MessageCircle, MoreHorizontal, Search, UserPlus, Users, X } from "lucide-react";
import { may, useAuth } from "@/lib/auth";
import { formatDateTime, formatINRCompact, formatRelative } from "@/lib/format";
import { toCsv } from "@/lib/marketing/csv";
import { useChangeLead, useLeads, useNow } from "@/lib/marketing/hooks";
import type { Lead, Source, Stage } from "@/lib/marketing/types";
import { HEAT, SOURCE, STAGES, heat, isOpen, isOverdue, phoneText, stageLabel, type Heat } from "@/lib/marketing/words";
import { cn, downloadBlob } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { Select } from "@/components/ui/select";
import { Skeleton, TableSkeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { SortableTH, Table, TableContainer, TBody, TD, TH, THead, TR, useSort } from "@/components/ui/table";
import { AddLeadDialog, ImportLeadsDialog } from "./add-lead";
import { ScoreBadge, SourceName } from "./bits";
import { BroadcastDialog } from "./broadcast";
import { CallDialog } from "./lead-actions";
import { LeadSheet, LostDialog } from "./lead-sheet";

type Key = "name" | "score" | "stage" | "enquired_at" | "follow_up_at";
type Show = "waiting" | "overdue" | "unread";
const SHOW: Record<Show, string> = { waiting: "Not contacted yet", overdue: "Follow-up overdue", unread: "New message" };

function exportLeads(rows: Lead[]) {
  const head = ["Name", "Phone", "Email", "City", "Requirement", "Budget", "Source", "Campaign", "Stage", "Score", "Owner", "Enquired", "Next step", "Next step at", "Order value"];
  const lines = rows.map((l) => [
    l.name, l.phone, l.email, l.city, l.requirement, l.budget, SOURCE[l.source], l.campaign, stageLabel(l.stage), l.score, l.owner,
    formatDateTime(l.enquired_at), l.follow_up_note, l.follow_up_at ? formatDateTime(l.follow_up_at) : "", l.deal_value,
  ]);
  downloadBlob(new Blob([toCsv(head, lines)], { type: "text/csv;charset=utf-8" }), "leads.csv");
}

export function LeadsPage() {
  const router = useRouter();
  const path = usePathname();
  const params = useSearchParams();
  const edit = may(useAuth().user, "marketing");
  const q = useLeads();
  const now = useNow();
  const [view, setView] = React.useState<"board" | "list">("board");
  const [text, setText] = React.useState("");
  const [source, setSource] = React.useState<string | null>(null);
  const [owner, setOwner] = React.useState<string | null>(null);
  const [warmth, setWarmth] = React.useState<string | null>(null);
  const [picked, setPicked] = React.useState<ReadonlySet<string>>(new Set());
  const [adding, setAdding] = React.useState(false);
  const [calling, setCalling] = React.useState(false);
  const [writing, setWriting] = React.useState(false);

  /** What is open or filtered lives in the address, so links and "back" work. */
  const go = (change: Record<string, string | null>, replace = false) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(change)) if (v) p.set(k, v); else p.delete(k);
    const to = p.size ? `${path}?${p}` : path;
    if (replace) router.replace(to, { scroll: false });
    else router.push(to, { scroll: false });
  };
  const stage = params.get("stage") as Stage | null;
  const show = params.get("show") as Show | null;
  const all = React.useMemo(() => q.data ?? [], [q.data]);
  const sources = [...new Set(all.map((l) => l.source))];
  const owners = [...new Set(all.flatMap((l) => (l.owner ? [l.owner] : [])))];

  const rows = React.useMemo(() => {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    const digits = text.replace(/\D/g, "");
    return all.filter((l) => {
      if (stage && l.stage !== stage) return false;
      if (show === "waiting" && (l.stage !== "new" || l.first_contact_at || l.do_not_contact)) return false;
      if (show === "overdue" && !isOverdue(l, now)) return false;
      if (show === "unread" && !l.unread) return false;
      if (source && l.source !== source) return false;
      if (owner && (owner === "-" ? l.owner : l.owner !== owner)) return false;
      if (warmth && heat(l.score) !== warmth) return false;
      const hay = `${l.name} ${l.email ?? ""} ${l.city ?? ""} ${l.requirement ?? ""} ${l.campaign ?? ""}`.toLowerCase();
      return words.every((w) => hay.includes(w)) || (digits.length > 3 && !!l.phone?.includes(digits));
    });
  }, [all, text, stage, show, source, owner, warmth, now]);
  const ids = rows.filter((l) => picked.has(l.id)).map((l) => l.id);
  const filtered = !!(stage || show || source || owner || warmth || text);
  const clear = () => {
    setText("");
    setSource(null);
    setOwner(null);
    setWarmth(null);
    go({ stage: null, show: null }, true);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-52">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Search leads" placeholder="Name, phone, city, need…" value={text} onChange={(e) => setText(e.target.value)} className="pl-9" />
        </div>
        <Select aria-label="Came from" className="w-[8.5rem]" value={source} onChange={setSource} allowNone noneLabel="All sources" options={sources.map((s: Source) => ({ value: s, label: SOURCE[s] }))} />
        <Select aria-label="Interest" className="w-[8.25rem]" value={warmth} onChange={setWarmth} allowNone noneLabel="Hot to cold" options={(Object.keys(HEAT) as Heat[]).map((h) => ({ value: h, label: HEAT[h].label }))} />
        {owners.length > 0 && (
          <Select aria-label="Looked after by" className="w-[8.5rem]" value={owner} onChange={setOwner} allowNone noneLabel="Whole team" options={[...owners.map((o) => ({ value: o, label: o })), { value: "-", label: "Nobody yet" }]} />
        )}
        <div className="ml-auto flex items-center gap-2">
          <Segmented aria-label="View" value={view} onChange={setView} options={[{ value: "board", label: "Board", icon: <Columns3 /> }, { value: "list", label: "List", icon: <List /> }]} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="outline" size="icon" aria-label="More"><MoreHorizontal /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {edit && <DropdownMenuItem onSelect={() => go({ import: "1" })}><FileUp /> Import a list</DropdownMenuItem>}
              <DropdownMenuItem disabled={!rows.length} onSelect={() => exportLeads(rows)}><Download /> Download {rows.length} as Excel list</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {edit && <Button onClick={() => setAdding(true)}><UserPlus /> Add lead</Button>}
        </div>
      </div>
      {(stage || show || filtered) && (
        <div className="flex flex-wrap items-center gap-2 text-[13px]">
          <span className="text-muted-foreground">{rows.length} of {all.length} leads</span>
          {stage && <Button size="xs" variant="secondary" onClick={() => go({ stage: null }, true)}>{stageLabel(stage)} <X /></Button>}
          {show && SHOW[show] && <Button size="xs" variant="secondary" onClick={() => go({ show: null }, true)}>{SHOW[show]} <X /></Button>}
          <Button size="xs" variant="ghost" onClick={clear}>Show all</Button>
        </div>
      )}

      {q.isError ? (
        <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>
      ) : q.isPending ? (
        view === "board" ? <div className="flex gap-3 overflow-hidden">{STAGES.map((s) => <Skeleton key={s.id} className="h-96 w-64 shrink-0" />)}</div> : <Card><TableSkeleton rows={8} cols={6} /></Card>
      ) : !all.length ? (
        <Card>
          <EmptyState
            icon={<Users />}
            title="No leads yet"
            description="Leads from your ads and your website appear here by themselves. You can also add people by hand or import a list."
            action={edit && <><Button onClick={() => setAdding(true)}><UserPlus /> Add lead</Button><Button variant="outline" onClick={() => go({ import: "1" })}><FileUp /> Import a list</Button></>}
          />
        </Card>
      ) : !rows.length ? (
        <Card><EmptyState icon={<Search />} title="Nobody matches" action={<Button variant="outline" onClick={clear}>Show all leads</Button>} /></Card>
      ) : view === "board" ? (
        <Board rows={rows} only={stage} edit={edit} now={now} onOpen={(id) => go({ lead: id })} />
      ) : (
        <LeadTable rows={rows} edit={edit} now={now} picked={picked} setPicked={setPicked} onOpen={(id) => go({ lead: id })} />
      )}

      {edit && view === "list" && ids.length > 0 && (
        <div className="sticky bottom-4 z-20 mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-2 rounded-xl border bg-popover p-2 pl-4 shadow-xl">
          <span className="text-[13px] font-medium">{ids.length} chosen</span>
          <Button size="sm" onClick={() => setCalling(true)}><Bot /> AI call</Button>
          <Button size="sm" variant="outline" onClick={() => setWriting(true)}><MessageCircle /> WhatsApp</Button>
          <Button size="sm" variant="outline" onClick={() => exportLeads(rows.filter((l) => picked.has(l.id)))}><Download /> Download</Button>
          <Button size="icon-sm" variant="ghost" aria-label="Choose nobody" onClick={() => setPicked(new Set())}><X /></Button>
        </div>
      )}
      <LeadSheet id={params.get("lead")} onClose={() => go({ lead: null }, true)} />
      <AddLeadDialog open={adding} onOpenChange={setAdding} />
      <ImportLeadsDialog open={params.get("import") === "1"} onOpenChange={(o) => !o && go({ import: null }, true)} />
      <CallDialog title={`Let the assistant call ${ids.length} ${ids.length === 1 ? "person" : "people"}`} leads={ids} open={calling} onOpenChange={setCalling} />
      {writing && <BroadcastDialog leads={ids} open onOpenChange={setWriting} />}
    </div>
  );
}

/** One column per stage. Cards can be dragged; the panel of a lead has the same choice as buttons. */
function Board({ rows, only, edit, now, onOpen }: { rows: Lead[]; only: Stage | null; edit: boolean; now: number; onOpen: (id: string) => void }) {
  const change = useChangeLead();
  const [drag, setDrag] = React.useState<Lead | null>(null);
  // the same, known at once: a quick flick drops before React has drawn again
  const held = React.useRef<Lead | null>(null);
  const [over, setOver] = React.useState<Stage | null>(null);
  const [lost, setLost] = React.useState<Lead | null>(null);
  const [more, setMore] = React.useState<Partial<Record<Stage, number>>>({});
  const moving = change.isPending ? change.variables : null;
  const at = (l: Lead) => (moving?.id === l.id && moving.change.stage) || l.stage;
  const letGo = () => {
    held.current = null;
    setDrag(null);
    setOver(null);
  };
  const drop = (s: Stage) => {
    const l = held.current;
    if (l && l.stage !== s) {
      if (s === "lost") setLost(l);
      else change.mutate({ id: l.id, change: { stage: s } });
    }
    letGo();
  };
  return (
    <>
      <div className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:scroll-px-0 sm:px-0">
        {STAGES.filter((s) => !only || s.id === only).map((s) => {
          const list = rows.filter((l) => at(l) === s.id).sort((a, b) => Number(isOverdue(b, now)) - Number(isOverdue(a, now)) || (isOpen(a) ? b.score - a.score : 0) || b.enquired_at.localeCompare(a.enquired_at));
          const value = list.reduce((n, l) => n + (l.deal_value ?? 0), 0);
          const shown = more[s.id] ?? 25;
          return (
            <section
              key={s.id}
              aria-label={s.label}
              onDragOver={(e) => {
                if (!held.current) return;
                e.preventDefault();
                setOver(s.id);
              }}
              onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(null)}
              onDrop={(e) => {
                e.preventDefault();
                drop(s.id);
              }}
              className={cn("flex w-[17rem] shrink-0 snap-start flex-col rounded-xl border bg-muted/40 transition-colors", over === s.id && "border-ring bg-accent")}
            >
              <header className="flex items-center justify-between gap-2 px-3 py-2.5 text-[13px]" title={s.hint}>
                <span className="font-medium">{s.label} <span className="tabular ml-1 font-normal text-muted-foreground">{list.length}</span></span>
                {value > 0 && <span className="tabular text-xs text-muted-foreground">{formatINRCompact(value)}</span>}
              </header>
              <div className="flex max-h-[calc(100dvh-20rem)] min-h-40 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2 [scrollbar-width:thin]">
                {list.slice(0, shown).map((l) => (
                  // a div, because Firefox does not let a real button be dragged
                  <div
                    key={l.id}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key !== "Enter" && e.key !== " ") return;
                      e.preventDefault();
                      onOpen(l.id);
                    }}
                    draggable={edit}
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", l.name);
                      e.dataTransfer.effectAllowed = "move";
                      held.current = l;
                      setDrag(l);
                    }}
                    onDragEnd={letGo}
                    onClick={() => onOpen(l.id)}
                    className={cn(
                      "w-full shrink-0 cursor-pointer rounded-lg border bg-card p-3 text-left text-[13px] shadow-xs transition hover:border-ring/50 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      drag?.id === l.id && "opacity-40",
                    )}
                  >
                    <span className="flex items-start justify-between gap-2">
                      <span className="min-w-0 truncate font-medium">{l.name}</span>
                      {isOpen(l) && <Badge variant={HEAT[heat(l.score)].variant}>{HEAT[heat(l.score)].label}</Badge>}
                    </span>
                    <span className="mt-0.5 line-clamp-2 text-muted-foreground">{[l.requirement, l.city].filter(Boolean).join(" · ") || phoneText(l.phone)}</span>
                    <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                      <SourceName source={l.source} />
                      <span>{formatRelative(l.enquired_at, now)}</span>
                      {l.owner && <span className="truncate">{l.owner}</span>}
                    </span>
                    <Signals lead={l} now={now} />
                  </div>
                ))}
                {!list.length && <p className="py-6 text-center text-xs text-muted-foreground">{drag ? "Drop here" : "Nobody"}</p>}
                {list.length > shown && <Button size="sm" variant="ghost" onClick={() => setMore({ ...more, [s.id]: shown + 50 })}>Show {Math.min(50, list.length - shown)} more</Button>}
              </div>
            </section>
          );
        })}
      </div>
      {lost && (
        <LostDialog name={lost.name} open onOpenChange={(o) => !o && setLost(null)} loading={change.isPending} onSave={(r) => change.mutate({ id: lost.id, change: { stage: "lost", lost_reason: r } }, { onSuccess: () => setLost(null) })} />
      )}
    </>
  );
}

/** What needs attention on a lead, only when there is something. */
function Signals({ lead: l, now }: { lead: Lead; now: number }) {
  const visit = l.site_visit_at && new Date(l.site_visit_at).getTime() > now && isOpen(l);
  const busy = l.last_call?.status === "queued" || l.last_call?.status === "dialing";
  if (!l.unread && !visit && !busy && !(l.follow_up_at && isOpen(l))) return null;
  return (
    <span className="mt-2 flex flex-wrap gap-1.5">
      {l.unread && <Badge variant="danger"><MessageCircle /> New message</Badge>}
      {busy && <Badge variant="info"><Bot /> {l.last_call?.status === "dialing" ? "On the phone" : "Call planned"}</Badge>}
      {visit && <Badge variant="success"><CalendarCheck /> {formatDateTime(l.site_visit_at)}</Badge>}
      {!visit && l.follow_up_at && isOpen(l) && <Badge variant={isOverdue(l, now) ? "danger" : "neutral"}><Bell /> {isOverdue(l, now) ? "Overdue" : formatDateTime(l.follow_up_at)}</Badge>}
    </span>
  );
}

function LeadTable({ rows, edit, now, picked, setPicked, onOpen }: { rows: Lead[]; edit: boolean; now: number; picked: ReadonlySet<string>; setPicked: (p: ReadonlySet<string>) => void; onOpen: (id: string) => void }) {
  const { sort, onSort } = useSort<Key>({ key: "enquired_at", dir: "desc" });
  const [shown, setShown] = React.useState(50);
  const order = (l: Lead): string | number => {
    switch (sort?.key) {
      case "name": return l.name.toLowerCase();
      case "score": return l.score;
      case "stage": return STAGES.findIndex((s) => s.id === l.stage);
      case "follow_up_at": return l.follow_up_at ?? "9999";
      default: return l.enquired_at;
    }
  };
  const list = [...rows].sort((a, b) => {
    const [x, y] = [order(a), order(b)];
    return (x < y ? -1 : x > y ? 1 : 0) * (sort?.dir === "desc" ? -1 : 1);
  });
  const chosen = rows.filter((l) => picked.has(l.id)).length;
  const toggle = (id: string) => {
    const n = new Set(picked);
    if (!n.delete(id)) n.add(id);
    setPicked(n);
  };
  return (
    <Card className="overflow-hidden">
      <TableContainer>
        <Table>
          <THead>
            <tr>
              {edit && <TH className="w-10"><Checkbox aria-label="Choose all" checked={chosen === rows.length ? true : chosen ? "indeterminate" : false} onCheckedChange={() => setPicked(chosen === rows.length ? new Set() : new Set(rows.map((l) => l.id)))} /></TH>}
              <SortableTH label="Lead" sortKey="name" sort={sort} onSort={onSort} />
              <SortableTH label="Interest" sortKey="score" sort={sort} onSort={onSort} />
              <SortableTH label="Stage" sortKey="stage" sort={sort} onSort={onSort} />
              <TH>Came from</TH>
              <SortableTH label="Enquired" sortKey="enquired_at" sort={sort} onSort={onSort} />
              <SortableTH label="Next step" sortKey="follow_up_at" sort={sort} onSort={onSort} />
              <TH>Owner</TH>
            </tr>
          </THead>
          <TBody>
            {list.slice(0, shown).map((l) => (
              <TR key={l.id} className="cursor-pointer" onClick={() => onOpen(l.id)}>
                {edit && <TD onClick={(e) => e.stopPropagation()}><Checkbox aria-label={`Choose ${l.name}`} checked={picked.has(l.id)} onCheckedChange={() => toggle(l.id)} /></TD>}
                <TD className="min-w-52">
                  <button type="button" className="text-left font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={(e) => { e.stopPropagation(); onOpen(l.id); }}>{l.name}</button>
                  {l.unread && <span className="ml-2 inline-block size-2 rounded-full bg-danger" title="New message" />}
                  <span className="block max-w-72 truncate text-xs text-muted-foreground"><span className="tabular">{phoneText(l.phone)}</span>{l.requirement && ` · ${l.requirement}`}</span>
                </TD>
                <TD><ScoreBadge lead={l} /></TD>
                <TD className="whitespace-nowrap">{stageLabel(l.stage)}</TD>
                <TD><SourceName source={l.source} />{l.campaign && <span className="block max-w-40 truncate text-xs text-muted-foreground">{l.campaign}</span>}</TD>
                <TD className="whitespace-nowrap text-muted-foreground">{formatRelative(l.enquired_at, now)}</TD>
                <TD className="max-w-56">{l.follow_up_at && isOpen(l) ? <><span className="block truncate">{l.follow_up_note ?? "Follow up"}</span><span className={cn("block text-xs text-muted-foreground", isOverdue(l, now) && "font-medium text-danger-soft-foreground")}>{formatDateTime(l.follow_up_at)}{isOverdue(l, now) && ", overdue"}</span></> : <span className="text-muted-foreground">—</span>}</TD>
                <TD className="whitespace-nowrap">{l.owner ?? <span className="text-muted-foreground">—</span>}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </TableContainer>
      {list.length > shown && <div className="border-t p-2 text-center"><Button size="sm" variant="ghost" onClick={() => setShown(shown + 100)}>Show more ({list.length - shown} left)</Button></div>}
    </Card>
  );
}
