"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, Inbox, LifeBuoy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useBadge } from "@/hooks/help";
import { useAuth } from "@/lib/auth";
import type { State } from "@/lib/help/types";
import { STATES } from "@/lib/help/words";
import { cn } from "@/lib/utils";

export function StateBadge({ state, team }: { state: State; team?: boolean }) {
  const s = STATES[state];
  return <Badge variant={s.tone} dot>{team ? s.team : s.person}</Badge>;
}

export function Count({ n, className }: { n?: number; className?: string }) {
  if (!n) return null;
  return <span className={cn("inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-danger px-1.5 text-[11px] font-semibold tabular text-white", className)}>{n > 99 ? "99+" : n}</span>;
}

/** The help center's own rooms. Only admins see more than the first. */
export function HelpTabs() {
  const path = usePathname();
  const { user } = useAuth();
  const { data } = useBadge();
  if (user?.role !== "admin") return null;
  const tabs = [
    { href: "/help", label: "Help center", icon: LifeBuoy, n: data?.mine },
    { href: "/help/desk", label: "Inbox", icon: Inbox, n: data?.desk },
    { href: "/help/alerts", label: "Alerts", icon: Bell, n: 0 },
  ];
  return (
    <nav aria-label="Help center" className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
      {tabs.map((t) => {
        const on = path === t.href;
        return (
          <Link key={t.href} href={t.href} aria-current={on ? "page" : undefined} className={cn("flex h-9 shrink-0 items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", on ? "bg-foreground text-background" : "text-muted-foreground hover:bg-accent hover:text-foreground")}>
            <t.icon className="size-4" /> {t.label} <Count n={t.n} />
          </Link>
        );
      })}
    </nav>
  );
}
