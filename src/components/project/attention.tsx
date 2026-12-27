"use client";
// What waits for somebody today, over all sites and leads.
import * as React from "react";
import Link from "next/link";
import { ArrowRight, CalendarCheck2, CalendarX2, CheckCheck, Clock, FilePlus2, IndianRupee, MapPin, MessageCircle, ReceiptText, Wrench } from "lucide-react";
import { may, useAuth } from "@/lib/auth";
import { formatINR, toNumber } from "@/lib/format";
import { useOverview } from "@/lib/marketing/hooks";
import { useSites } from "@/lib/works/hooks";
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
export function useWaiting(): Item[] | null {
  const { user } = useAuth();
  const leads = may(user, "see_marketing");
  const overview = useOverview(30, leads);
  const sites = useSites({ live: true });
  return React.useMemo(() => {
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
      if (due > 0) items.push({ icon: <IndianRupee />, text: `${formatINR(due)} due from the customer`, where: s.name, href: to("payments") });
      if (s.changes > 0) items.push({ icon: <FilePlus2 />, text: few(s.changes, "change waits for the customer", "changes wait for the customer"), where: s.name, href: to("changes") });
      if (s.bills) items.push({ icon: <ReceiptText />, text: few(s.bills, "contractor bill to settle", "contractor bills to settle"), where: s.name, href: to("contractors") });
      if (s.defects > 0) items.push({ icon: <Wrench />, text: few(s.defects, "defect not closed", "defects not closed"), where: s.name, href: to("quality") });
    }
    return items.sort((a, b) => Number(!!b.late) - Number(!!a.late));
  }, [leads, overview.data, overview.isPending, sites.data, sites.isPending]);
}

const FIRST = 6;

export function Attention({ items }: { items: Item[] | null }) {
  const [all, setAll] = React.useState(false);
  const list = items ?? [];
  return (
    <section id="waiting" aria-labelledby="waiting-title" className="flex scroll-mt-20 flex-col rounded-2xl border bg-card p-5">
      <h2 id="waiting-title" className="flex items-center gap-2 text-lg font-semibold tracking-tight">
        Needs you now {list.length > 0 && <span className="tabular flex h-6 min-w-6 items-center justify-center rounded-full bg-brand px-1.5 text-xs font-bold text-brand-foreground">{list.length}</span>}
      </h2>
      {items === null ? (
        <p className="mt-4 text-sm text-muted-foreground">Looking…</p>
      ) : !list.length ? (
        <div className="flex flex-1 flex-col items-center justify-center py-8 text-center">
          <span className="flex size-14 items-center justify-center rounded-full bg-success-soft text-success-soft-foreground"><CheckCheck className="size-6" /></span>
          <p className="mt-3 font-semibold">All clear</p>
          <p className="text-[13px] text-muted-foreground">No late work, open payments or waiting leads.</p>
        </div>
      ) : (
        <ul className="-mx-2 mt-3 space-y-0.5">
          {(all ? list : list.slice(0, FIRST)).map((i) => (
            <li key={i.href + i.text}>
              <Link href={i.href} className="group flex items-center gap-3 rounded-xl px-2 py-2 transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4", i.late ? "bg-danger-soft text-danger-soft-foreground" : "bg-primary-soft text-primary-soft-foreground")}>{i.icon}</span>
                <span className="min-w-0 flex-1">
                  <span className="block break-words text-[13px] font-medium leading-snug">{i.text}</span>
                  <span className="flex items-center gap-1 truncate text-xs text-muted-foreground"><MapPin className="size-3 shrink-0" /> {i.where}</span>
                </span>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground transition group-hover:translate-x-0.5" />
              </Link>
            </li>
          ))}
        </ul>
      )}
      {list.length > FIRST && (
        <button type="button" onClick={() => setAll(!all)} className="mt-2 self-start rounded text-[13px] font-medium underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          {all ? "Show fewer" : `Show all ${list.length}`}
        </button>
      )}
    </section>
  );
}
