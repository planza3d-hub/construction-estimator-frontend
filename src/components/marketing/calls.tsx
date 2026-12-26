"use client";
import * as React from "react";
import Link from "next/link";
import { Bot, PhoneCall, Plug, X } from "lucide-react";
import { may, useAuth } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { marketing } from "@/lib/marketing/api";
import { useAct, useCalls, useConnections, useMarketingSettings } from "@/lib/marketing/hooks";
import type { Call } from "@/lib/marketing/types";
import { PURPOSES, duration, phoneText } from "@/lib/marketing/words";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Segmented } from "@/components/ui/segmented";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { TableSkeleton } from "@/components/ui/skeleton";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { Table, TableContainer, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { CallBadge, CallNotes } from "./call-notes";

type Show = "all" | "open" | "good" | "again" | "missed";
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const good = (c: Call) => c.outcome === "site_visit" || c.outcome === "interested";
const missed = (c: Call) => c.status === "no_answer" || c.status === "busy" || c.status === "failed";
const waiting = (c: Call) => c.status === "queued" || c.status === "dialing";
const FILTER: Record<Show, (c: Call) => boolean> = { all: () => true, open: waiting, good, again: (c) => c.outcome === "call_back", missed };

export function CallsPage() {
  const edit = may(useAuth().user, "marketing");
  const q = useCalls();
  const [show, setShow] = React.useState<Show>("all");
  const [shown, setShown] = React.useState(50);
  const [open, setOpen] = React.useState<Call | null>(null);
  const stop = useAct((id: string) => marketing.stopCall(id), { done: "Call cancelled" });
  const all = q.data ?? [];
  const rows = all.filter(FILTER[show]);
  const count = (s: Show) => all.filter(FILTER[s]).length;
  const label = (s: Show, l: string) => ({ value: s, label: <>{l} <span className="tabular font-normal opacity-70">{count(s)}</span></> });

  if (q.isError) return <Card><ErrorState error={q.error} onRetry={() => q.refetch()} /></Card>;
  return (
    <div className="grid items-start gap-5 xl:grid-cols-[1fr_240px] 2xl:grid-cols-[1fr_300px]">
      <div className="min-w-0 space-y-4">
        {all.length > 0 && (
          <Segmented aria-label="Which calls" value={show} onChange={setShow} className="max-w-full overflow-x-auto [scrollbar-width:none] [&_button]:shrink-0 [&_button]:whitespace-nowrap" options={[label("all", "All"), label("open", "Waiting"), label("good", "Interested"), label("again", "Call again"), label("missed", "Not reached")]} />
        )}
        <Card className="overflow-hidden">
          {q.isPending ? (
            <TableSkeleton rows={6} cols={5} />
          ) : !rows.length ? (
            <EmptyState
              icon={<PhoneCall />}
              title={all.length ? "No calls here" : "No calls yet"}
              description={all.length ? undefined : "Open a lead and press \"AI call\", or choose several in the list. The assistant can also call every new lead by itself."}
              action={!all.length && <Button asChild variant="outline"><Link href="/marketing/leads">Open leads</Link></Button>}
            />
          ) : (
            <TableContainer>
              <Table>
                <THead><tr><TH>Lead</TH><TH>Result</TH><TH>What was said</TH><TH>When</TH><TH numeric>Length</TH><TH /></tr></THead>
                <TBody>
                  {rows.slice(0, shown).map((c) => (
                    <TR key={c.id} className="cursor-pointer" onClick={() => setOpen(c)}>
                      <TD className="min-w-40">
                        <button type="button" className="text-left font-medium hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={(e) => { e.stopPropagation(); setOpen(c); }}>{c.name}</button>
                        <span className="tabular block whitespace-nowrap text-xs text-muted-foreground">{phoneText(c.phone)}</span>
                      </TD>
                      <TD><CallBadge call={c} /></TD>
                      <TD className="min-w-64 max-w-md xl:min-w-40 2xl:min-w-64"><span className="line-clamp-2 text-[13px]">{c.summary ?? c.reason ?? <span className="text-muted-foreground">{PURPOSES.find((p) => p.value === c.purpose)?.label ?? c.purpose}</span>}</span></TD>
                      <TD className="whitespace-nowrap text-[13px] text-muted-foreground">{formatDateTime(c.started_at ?? c.due_at)}{c.automatic && <span className="block text-xs">automatic{c.try_no > 1 ? `, try ${c.try_no}` : ""}</span>}</TD>
                      <TD numeric>{duration(c.seconds)}</TD>
                      <TD>{edit && c.status === "queued" && <Button size="xs" variant="ghost" disabled={stop.isPending} onClick={(e) => { e.stopPropagation(); stop.mutate(c.id); }}><X /> Cancel</Button>}</TD>
                    </TR>
                  ))}
                </TBody>
              </Table>
            </TableContainer>
          )}
          {rows.length > shown && <div className="border-t p-2 text-center"><Button size="sm" variant="ghost" onClick={() => setShown(shown + 100)}>Show more</Button></div>}
        </Card>
      </div>
      <Rules />
      <Sheet open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <SheetContent className="sm:max-w-lg" aria-describedby={undefined}>
          {open && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 border-b p-5 pr-14">
                <SheetTitle className="text-lg">{open.name}</SheetTitle>
                <Button size="sm" variant="outline" asChild><Link href={`/marketing/leads?lead=${open.lead_id}`}>Open the lead</Link></Button>
              </div>
              <div className="flex-1 space-y-4 overflow-y-auto p-5">
                <CallBadge call={all.find((c) => c.id === open.id) ?? open} />
                <CallNotes id={open.id} editable={edit} />
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}

/** How the assistant works at the moment, and where to change it. */
function Rules() {
  const s = useMarketingSettings().data;
  const on = useConnections().data?.accounts.sarvam?.status === "connected";
  if (!s) return null;
  const row = s.call_days.length > 2 && s.call_days.every((d, i) => i === 0 || d === s.call_days[i - 1] + 1);
  const days = s.call_days.length === 7 ? "every day" : row ? `${DAYS[s.call_days[0] - 1]} to ${DAYS[s.call_days.at(-1)! - 1]}` : s.call_days.map((d) => DAYS[d - 1]).join(", ");
  const rows = [
    ["Hours", `${s.call_from} to ${s.call_to}, ${days}`],
    ["New leads", s.auto_call ? `Called ${s.call_after_minutes ? `after ${s.call_after_minutes} minutes` : "at once"}` : "Not called by themselves"],
    ["Nobody answers", `Up to ${s.call_tries} tries, ${s.retry_hours} hours apart`],
    ["Name", s.agent_name],
  ];
  return (
    <Card>
      <CardHeader><CardTitle className="flex items-center gap-2"><Bot className="size-4" /> Calling assistant</CardTitle></CardHeader>
      <CardContent className="space-y-4 text-[13px]">
        {!on && <p className="rounded-lg bg-warning-soft p-3 text-warning-soft-foreground">Not connected yet. No calls are made.</p>}
        <dl className="space-y-2.5">{rows.map(([k, v]) => <div key={k}><dt className="text-xs text-muted-foreground">{k}</dt><dd>{v}</dd></div>)}</dl>
        <p className="text-xs text-muted-foreground">People who ask not to be called are never called again.</p>
        <Button size="sm" variant="outline" asChild><Link href="/marketing/setup">{on ? "Change" : <><Plug /> Connect</>}</Link></Button>
      </CardContent>
    </Card>
  );
}
