"use client";
// What waits for somebody today, over all sites and leads.
import * as React from "react";
import Link from "next/link";
import { CalendarCheck2, CalendarX2, CheckCheck, Clock, FilePlus2, IndianRupee, MessageCircle, ReceiptText, Wrench } from "lucide-react";
import { may, useAuth } from "@/lib/auth";
import { formatINR, toNumber } from "@/lib/format";
import { useOverview } from "@/lib/marketing/hooks";
import { useSites } from "@/lib/works/hooks";
import { ChevronRight } from "@/components/brand/icons";
import s from "@/components/dashboard/dashboard.module.css";
import { cn } from "@/lib/utils";

const few = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

interface Item {
  icon: React.ReactNode;
  text: string;
  where: string;
  href: string;
  late?: boolean;
}

/** null while it is still being looked up. */
export function useWaiting() {
  const { user } = useAuth();
  const costs = may(user, "see_cost");
  const leads = may(user, "see_marketing");
  const overview = useOverview(30, leads);
  const sites = useSites({ live: true });
  const items = React.useMemo(() => {
    if (sites.isPending || (leads && overview.isPending)) return null;
    const n = overview.data?.now;
    const items: Item[] = [];
    if (n?.waiting) items.push({ icon: <Clock />, text: few(n.waiting, "new lead waits for a first call", "new leads wait for a first call"), where: "Leads", href: "/marketing/leads?show=waiting", late: true });
    if (n?.unread) items.push({ icon: <MessageCircle />, text: few(n.unread, "chat to answer", "chats to answer"), where: "WhatsApp", href: "/marketing/whatsapp" });
    for (const v of n?.visits ?? []) items.push({ icon: <CalendarCheck2 />, text: `Site visit with ${v.name}`, where: new Date(v.at).toLocaleString("en-IN", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }), href: "/marketing/leads" });
    for (const s of sites.data ?? []) {
      const to = (page: string) => `/projects/${s.project_id}/${page}`;
      const due = toNumber(s.due) ?? 0;
      if (s.late > 0) items.push({ icon: <CalendarX2 />, text: few(s.late, "stage is late", "stages are late"), where: s.name, href: to("progress"), late: true });
      if (costs && due > 0) items.push({ icon: <IndianRupee />, text: `${formatINR(due)} due from the customer`, where: s.name, href: to("payments") });
      if (s.changes > 0) items.push({ icon: <FilePlus2 />, text: few(s.changes, "change waits for the customer", "changes wait for the customer"), where: s.name, href: to("changes") });
      if (costs && s.bills) items.push({ icon: <ReceiptText />, text: few(s.bills, "contractor bill to settle", "contractor bills to settle"), where: s.name, href: to("contractors") });
      if (s.defects > 0) items.push({ icon: <Wrench />, text: few(s.defects, "defect not closed", "defects not closed"), where: s.name, href: to("quality") });
    }
    return items.sort((a, b) => Number(!!b.late) - Number(!!a.late));
  }, [leads, costs, overview.data, overview.isPending, sites.data, sites.isPending]);
  const failed = [sites.isError && "site", leads && overview.isError && "lead"].filter(Boolean);
  return { items, failed, retry() {
    if (sites.isError) void sites.refetch();
    if (leads && overview.isError) void overview.refetch();
  } };
}

const FIRST = 3;

export function Attention() {
  const { items, failed, retry } = useWaiting();
  const [all, setAll] = React.useState(false);
  const list = items ?? [];
  return (
    <section id="waiting" aria-labelledby="waiting-title" className={s.attention}>
      <h2 id="waiting-title">Needs attention</h2>
      {!!failed.length && <div role="status" className="mt-2 text-sm">
        Some {failed.join(" and ")} updates are unavailable.{" "}
        <button className="font-semibold underline" onClick={retry}>Retry</button>
      </div>}
      {items === null ? (
        <p role="status" className="mt-4 text-sm text-muted-foreground">Checking for updates…</p>
      ) : list.length ? (
        <ul>
          {(all ? list : list.slice(0, FIRST)).map((i, index) => (
            <li key={i.href + i.text + index}>
              <Link href={i.href}>
                <span className={cn(s.taskIcon, i.late && s.late)}>{i.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block wrap-anywhere leading-tight">{i.text}</span>
                  <span className="mt-0.5 block truncate text-xs font-normal text-muted-foreground">{i.where}</span>
                </span>
                <ChevronRight className="size-5 shrink-0" />
              </Link>
            </li>
          ))}
        </ul>
      ) : !failed.length && (
        <div role="status" className="flex flex-1 flex-col items-center justify-center gap-2 py-6 text-center">
          <CheckCheck className="size-8 text-success" />
          <p className="font-semibold">All clear</p>
          <p className="text-sm text-muted-foreground">No pending actions right now.</p>
        </div>
      )}
      {list.length > FIRST && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="mt-2 self-start rounded text-sm font-semibold underline-offset-4 hover:underline">
          {all ? "Show fewer" : `Show all ${list.length} items`}
        </button>
      )}
    </section>
  );
}
