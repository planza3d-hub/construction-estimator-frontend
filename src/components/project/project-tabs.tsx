"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Box, Calculator, ClipboardList, Contact, FilePlus2, FileText, HardHat, IndianRupee, LayoutGrid, PencilRuler, ShieldCheck, Stamp, Users } from "lucide-react";
import { may, useAuth } from "@/lib/auth";
import { useSite } from "@/lib/works/hooks";
import { cn } from "@/lib/utils";

/** Pages that need a started site; before that they all offer to start it. */
const AFTER_ORDER = /\/(payments|changes|contractors|quality|customer)$/;

export function ProjectTabs({ projectId }: { projectId: string }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const started = useSite(projectId).data?.started;
  const cost = may(user, "see_cost");
  const nav = React.useRef<HTMLElement>(null);
  // more tabs than fit on a small screen: keep the open one in view
  React.useEffect(() => {
    const a = nav.current?.querySelector<HTMLElement>("[aria-current=page]");
    if (a && nav.current) nav.current.scrollLeft = a.offsetLeft - (nav.current.clientWidth - a.clientWidth) / 2;
  }, [pathname, started]);
  const base = `/projects/${projectId}`;
  const tabs = [
    { href: base, label: "Overview", icon: LayoutGrid, exact: true },
    { href: `${base}/requirements`, label: "Requirements", icon: ClipboardList },
    { href: `${base}/plans`, label: "Plans", icon: PencilRuler },
    { href: `${base}/structure`, label: "Structure", icon: Box },
    { href: `${base}/approval`, label: "Approval", icon: Stamp },
    ...(cost ? [{ href: `${base}/estimate`, label: "Estimate", icon: Calculator }] : []),
    { href: `${base}/documents`, label: "Documents", icon: FileText },
    // after the order; before the site is started one tab offers to start it
    { href: `${base}/progress`, label: started ? "Progress" : "Site", icon: HardHat },
    ...(started
      ? [
          ...(cost ? [{ href: `${base}/payments`, label: "Payments", icon: IndianRupee }] : []),
          { href: `${base}/changes`, label: "Extra work", icon: FilePlus2 },
          { href: `${base}/contractors`, label: "Contractors", icon: Users },
          { href: `${base}/quality`, label: "Quality", icon: ShieldCheck },
          ...(may(user, "customer") ? [{ href: `${base}/customer`, label: "Customer", icon: Contact }] : []),
        ]
      : []),
  ];
  return (
    <nav ref={nav} aria-label="Project sections" className="relative [scrollbar-width:none] -mb-px flex gap-1 overflow-x-auto">
      {tabs.map((t) => {
        const active = "exact" in t ? pathname === t.href : pathname.startsWith(t.href) || (t.label === "Site" && AFTER_ORDER.test(pathname));
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex h-11 shrink-0 items-center gap-2 rounded-t-lg border-b-2 px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
              active
                ? "border-brand bg-primary-soft font-bold text-primary-soft-foreground"
                : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
            )}
          >
            <t.icon className={cn("size-4", active && "text-primary-soft-foreground")} />
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
