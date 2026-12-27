"use client";
// What waits for somebody today, over all sites and leads.
import Link from "next/link";
import { ArrowRight, CalendarX2, Clock, FilePlus2, IndianRupee, MessageCircle, Wrench } from "lucide-react";
import { may, useAuth } from "@/lib/auth";
import { formatINR, toNumber } from "@/lib/format";
import { useOverview } from "@/lib/marketing/hooks";
import { useSites } from "@/lib/works/hooks";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const few = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;

export function Attention() {
  const { user } = useAuth();
  return may(user, "see_marketing") ? <WithLeads /> : <Waiting leads={[]} />;
}

function WithLeads() {
  const n = useOverview(30).data?.now;
  return (
    <Waiting
      leads={[
        ...(n?.waiting ? [{ icon: <Clock />, text: few(n.waiting, "new lead waits for a first call", "new leads wait for a first call"), href: "/marketing/leads?show=waiting" }] : []),
        ...(n?.unread ? [{ icon: <MessageCircle />, text: few(n.unread, "WhatsApp chat to answer", "WhatsApp chats to answer"), href: "/marketing/whatsapp" }] : []),
      ]}
    />
  );
}

function Waiting({ leads }: { leads: { icon: React.ReactNode; text: string; href: string }[] }) {
  const sites = useSites().data ?? [];
  const items = [
    ...leads,
    ...sites.flatMap((s) => {
      const to = (page: string) => `/projects/${s.project_id}/${page}`;
      const due = toNumber(s.due) ?? 0;
      return [
        ...(s.late > 0 ? [{ icon: <CalendarX2 />, text: `${s.name}: ${few(s.late, "stage is late", "stages are late")}`, href: to("progress") }] : []),
        ...(due > 0 ? [{ icon: <IndianRupee />, text: `${s.name}: ${formatINR(due)} due from the customer`, href: to("payments") }] : []),
        ...(s.changes > 0 ? [{ icon: <FilePlus2 />, text: `${s.name}: ${few(s.changes, "change waits", "changes wait")} for the customer`, href: to("changes") }] : []),
        ...(s.defects > 0 ? [{ icon: <Wrench />, text: `${s.name}: ${few(s.defects, "defect", "defects")} not closed`, href: to("quality") }] : []),
      ];
    }),
  ];
  if (!items.length) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>Needs you now</CardTitle>
      </CardHeader>
      <CardContent className="grid gap-x-4 px-2 pb-3 md:grid-cols-2">
        {items.slice(0, 8).map((i) => (
          <Link key={i.text} href={i.href} className="flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="text-warning-soft-foreground [&_svg]:size-4">{i.icon}</span>
            <span className="min-w-0 flex-1 break-words">{i.text}</span>
            <ArrowRight className="size-4 shrink-0 text-muted-foreground" />
          </Link>
        ))}
      </CardContent>
    </Card>
  );
}
