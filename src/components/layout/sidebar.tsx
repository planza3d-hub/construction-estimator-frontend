"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen, Plus } from "lucide-react";
import { cn, APP_NAME } from "@/lib/utils";
import { LogoMark } from "@/components/common/logo";
import { Tooltip } from "@/components/ui/tooltip";
import { may, useAuth } from "@/lib/auth";
import { NavCount } from "@/components/help/provider";
import { NAV, isActive } from "./nav";

export function SidebarNav({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const { user } = useAuth();
  return (
    <nav className="flex flex-col gap-0.5" aria-label="Main">
      {NAV.map((item, i) => ({ ...item, group: item.group ?? NAV.slice(0, i).findLast((n) => n.group)?.group }))
        .filter((n) => !n.needs || may(user, n.needs))
        .map((item, i, shown) => {
        const heading = item.group && item.group !== shown[i - 1]?.group ? item.group : null;
        const active = isActive(pathname, item.href, item.exact);
        const Icon = item.icon;
        const link = (
          <Link
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            aria-label={collapsed ? item.label : undefined}
            className={cn(
              "group relative flex h-9 items-center gap-3 rounded-lg px-2.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              active
                ? "bg-brand font-semibold text-brand-foreground"
                : "text-white/70 hover:bg-white/10 hover:text-white",
              collapsed && "justify-center px-0",
            )}
          >
            <Icon className="size-4 shrink-0 transition-transform group-hover:scale-110" />
            {!collapsed && <span className="truncate">{item.label}</span>}
            {item.href === "/help" && <NavCount collapsed={collapsed} />}
          </Link>
        );
        return (
          <React.Fragment key={item.href}>
            {heading && (collapsed ? <hr className="mx-2 my-2 border-white/10" /> : <p className="mb-1 mt-4 px-2.5 text-[11px] font-medium text-white/60">{heading}</p>)}
            {collapsed ? (
              <Tooltip content={item.label} side="right">
                {link}
              </Tooltip>
            ) : (
              link
            )}
          </React.Fragment>
        );
      })}
    </nav>
  );
}

export function NewProject({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const { user } = useAuth();
  if (!may(user, "projects")) return null;
  const link = (
    <Link
      href="/projects?new=1"
      onClick={onNavigate}
      aria-label={collapsed ? "New project" : undefined}
      className={cn(
        "mb-4 flex h-9 items-center gap-2 rounded-lg border border-dashed border-brand/60 bg-brand/10 px-2.5 text-[13px] font-medium text-brand transition hover:bg-brand/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        collapsed && "justify-center px-0",
      )}
    >
      <Plus className="size-4" />
      {!collapsed && "New project"}
    </Link>
  );
  return collapsed ? <Tooltip content="New project" side="right">{link}</Tooltip> : link;
}

export function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  return (
    <aside
      className={cn(
        "side-menu sticky top-0 hidden h-screen shrink-0 flex-col transition-[width] duration-200 lg:flex",
        collapsed ? "w-[64px]" : "w-60",
      )}
    >
      <div className={cn("flex h-14 items-center gap-2.5 px-4", collapsed && "justify-center px-0")}>
        <LogoMark />
        {!collapsed && (
          <div className="min-w-0 leading-tight">
            <p className="truncate text-sm font-semibold tracking-tight">{APP_NAME}</p>
            <p className="text-[11px] text-white/60">Plan, 3D and cost</p>
          </div>
        )}
      </div>
      <div className={cn("min-h-0 overflow-y-auto px-3 pt-2 [scrollbar-width:thin]", collapsed && "px-2 [scrollbar-width:none]")}>
        <NewProject collapsed={collapsed} />
        <SidebarNav collapsed={collapsed} />
      </div>
      <div className={cn("mt-auto p-3", collapsed && "px-2")}>
        <button
          type="button"
          onClick={onToggle}
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className={cn(
            "flex h-8 w-full items-center gap-2 rounded-lg px-2.5 text-xs text-white/60 transition hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
            collapsed && "justify-center px-0",
          )}
        >
          {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
          {!collapsed && "Collapse"}
        </button>
      </div>
    </aside>
  );
}
