"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, FileText, LayoutDashboard, MessageCircle, PhoneCall, RefreshCw, Settings2, Sparkles, Users } from "lucide-react";
import { toast } from "sonner";
import { may, useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { marketing } from "@/lib/marketing/api";
import { useAct, useOverview } from "@/lib/marketing/hooks";
import { PageContainer } from "@/components/layout/page";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";

const TABS = [
  { href: "/marketing", label: "Overview", icon: LayoutDashboard },
  { href: "/marketing/create", label: "Create", icon: Sparkles },
  { href: "/marketing/leads", label: "Leads", icon: Users },
  { href: "/marketing/ads", label: "Ads", icon: BarChart3 },
  { href: "/marketing/calls", label: "AI calls", icon: PhoneCall },
  { href: "/marketing/whatsapp", label: "WhatsApp", icon: MessageCircle },
  { href: "/marketing/templates", label: "Templates", icon: FileText },
  { href: "/marketing/setup", label: "Set up", icon: Settings2 },
];

/** Title, tabs and the note about example data around every marketing page. */
export function MarketingFrame({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const { user } = useAuth();
  const tabs = React.useRef<HTMLElement>(null);
  // on a phone the open tab may lie outside the visible part
  React.useEffect(() => {
    const on = tabs.current?.querySelector<HTMLElement>("[aria-current=page]");
    if (on) tabs.current?.scrollTo({ left: on.offsetLeft - 60 });
  }, [path]);
  const o = useOverview(30);
  const now = o.data?.now;
  const sync = useAct(marketing.sync, {
    done: (r) => (r.problems.length ? null : r.new ? `${r.new} new lead${r.new === 1 ? "" : "s"}` : "Everything is up to date"),
    then: (r) => r.problems.forEach((p) => toast.error(p)),
  });
  const remove = useAct(() => marketing.removeExample(), { done: "Example data removed" });
  const connected = now?.connected.some((c) => c === "meta" || c === "google");

  return (
    <PageContainer className="space-y-5">
      <PageHeader
        title="Marketing"
        description="Manage campaigns, leads, calls and messages."
        actions={
          connected && may(user, "marketing") && (
            <Button variant="outline" loading={sync.isPending} onClick={() => sync.mutate(undefined)}>
              {!sync.isPending && <RefreshCw />} Refresh now
            </Button>
          )
        }
      />
      <nav ref={tabs} aria-label="Marketing" className="relative -mx-4 flex gap-1 overflow-x-auto border-b px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {TABS.map((t) => {
          const on = path === t.href;
          const count = t.href.endsWith("/leads") ? now?.waiting : t.href.endsWith("/whatsapp") ? now?.unread : 0;
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={on ? "page" : undefined}
              className={cn(
                "-mb-px flex h-11 shrink-0 items-center gap-2 rounded-t-lg border-b-2 px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                on ? "border-brand bg-primary-soft font-bold text-primary-soft-foreground" : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              <t.icon className="size-4" /> {t.label}
              {!!count && (
                <span className="tabular rounded-full bg-danger-soft px-1.5 text-[11px] leading-4 text-danger-soft-foreground">{count}</span>
              )}
            </Link>
          );
        })}
      </nav>
      {now?.sample && (
        <Callout
          className={path === "/marketing" ? undefined : "items-center py-2"}
          title="You are looking at example data"
          action={
            may(user, "marketing") && (
              <Button size="sm" variant="outline" loading={remove.isPending} onClick={() => remove.mutate(undefined)}>
                Remove it
              </Button>
            )
          }
        >
          {path === "/marketing" && "These people and figures are invented. Nobody is called or messaged. It disappears by itself when your first real lead or ad arrives."}
        </Callout>
      )}
      {children}
    </PageContainer>
  );
}
