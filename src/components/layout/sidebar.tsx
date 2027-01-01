"use client";
import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { Plus } from "@/components/brand/icons";
import { cn } from "@/lib/utils";
import { Logo } from "@/components/common/logo";
import { Tooltip } from "@/components/ui/tooltip";
import { may, useAuth } from "@/lib/auth";
import { NavCount } from "@/components/help/provider";
import { NAV, isActive } from "./nav";

export function SidebarNav({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const visible = NAV.filter((n) => !n.needs || may(user, n.needs));
  return (
    <nav className="workspace-nav" aria-label="Main" data-compact={!!collapsed}>
      {visible.map((item, i) => {
        const heading = item.group && item.group !== visible[i - 1]?.group ? item.group : null;
        const active = isActive(pathname, item.href, item.exact);
        const Icon = item.icon;
        const link = (
          <Link href={item.href} onClick={onNavigate} aria-current={active ? "page" : undefined}
            aria-label={collapsed ? item.label : undefined} className="workspace-link">
            <Icon strokeWidth={active ? 2.1 : 1.75} aria-hidden />
            {!collapsed && <span className="truncate">{item.label}</span>}
            {item.href === "/help" && <NavCount collapsed={collapsed} />}
          </Link>
        );
        return (
          <React.Fragment key={item.href}>
            {heading === "Account" ? <div className="workspace-divider" aria-hidden /> : heading &&
              (collapsed ? <hr className="mx-2 my-2 border-white/20" /> : <p>{heading}</p>)}
            {collapsed ? <Tooltip content={item.label} side="right">{link}</Tooltip> : link}
          </React.Fragment>
        );
      })}
    </nav>
  );
}

export function NewProject() {
  const { user } = useAuth();
  if (!may(user, "projects")) return null;
  return (
    <Link href="/projects?new=1" aria-label="New project" className="new-project">
      <Plus aria-hidden /><span className="hidden sm:inline">New project</span>
    </Link>
  );
}

export function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  return (
    <aside className={cn("side-menu workspace-rail sticky top-0 hidden h-dvh shrink-0 flex-col lg:flex", collapsed && "is-compact")}>
      <div className="workspace-logo">
        <Link href="/dashboard" className="min-w-0" aria-label="Planza3D dashboard">
          <Logo compact={collapsed} className={collapsed ? "w-8" : "w-full"} />
        </Link>
      </div>
      <SidebarNav collapsed={collapsed} />
      <button type="button" onClick={onToggle} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        aria-expanded={!collapsed} className="rail-fold" title={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
        {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
      </button>
    </aside>
  );
}
