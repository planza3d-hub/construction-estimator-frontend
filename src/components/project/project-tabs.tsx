"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Calculator, ClipboardList, LayoutGrid, PencilRuler } from "lucide-react";
import { cn } from "@/lib/utils";

export function ProjectTabs({ projectId }: { projectId: string }) {
  const pathname = usePathname();
  const base = `/projects/${projectId}`;
  const tabs = [
    { href: base, label: "Overview", icon: LayoutGrid, exact: true },
    { href: `${base}/requirements`, label: "Requirements", icon: ClipboardList },
    { href: `${base}/plans`, label: "Plans", icon: PencilRuler },
    { href: `${base}/estimate`, label: "Estimate", icon: Calculator },
  ];
  return (
    <nav aria-label="Project sections" className="-mb-px flex gap-1 overflow-x-auto">
      {tabs.map((t) => {
        const active = t.exact ? pathname === t.href : pathname.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex h-10 shrink-0 items-center gap-2 border-b-2 px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
              active
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:border-border hover:text-foreground",
            )}
          >
            <t.icon className={cn("size-4", active && "text-primary")} />
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
