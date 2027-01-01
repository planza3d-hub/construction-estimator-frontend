"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { Dialog as D } from "radix-ui";
import { Building2, CornerDownLeft } from "lucide-react";
import { Search } from "@/components/brand/icons";
import { useProjects } from "@/hooks/queries";
import { formatINRCompact } from "@/lib/format";
import { Kbd } from "@/components/ui/kbd";
import { may, useAuth } from "@/lib/auth";
import { NAV } from "./nav";

/** ⌘K / Ctrl+K palette: jump to pages and projects. */
export function CommandSearch() {
  const [open, setOpen] = React.useState(false);
  const router = useRouter();
  const { user } = useAuth();
  const { data: projects } = useProjects();

  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Search projects and pages" aria-keyshortcuts="Control+k Meta+k" title="Search projects and pages (⌘ K or Ctrl K)" className="header-search header-tool"
      >
        <Search aria-hidden strokeWidth={1.7} />
        <span className="hidden sm:inline">Search projects</span>
      </button>
      <D.Root open={open} onOpenChange={setOpen}>
        <D.Portal>
          <D.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px]" />
          <D.Content className="fixed left-1/2 top-[15vh] z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-2xl border bg-popover shadow-2xl data-[state=open]:animate-in">
            <D.Title className="sr-only">Search projects and pages</D.Title>
            <D.Description className="sr-only">Search by project, client, city or page name.</D.Description>
            <Command loop>
              <div className="flex items-center gap-2 border-b px-4">
                <Search className="size-4 text-muted-foreground" />
                <Command.Input
                  autoFocus
                  placeholder="Search projects, clients, cities or pages…"
                  className="h-12 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
                />
                <Kbd>Esc</Kbd>
              </div>
              <Command.List className="max-h-[50vh] overflow-y-auto p-2">
                <Command.Empty className="py-10 text-center text-sm text-muted-foreground">No results.</Command.Empty>
                {projects && projects.length > 0 && (
                  <Command.Group heading="Projects" className="cmdk-group">
                    {projects.map((p) => (
                      <Command.Item
                        key={p.id}
                        value={`${p.name} ${p.client_name ?? ""} ${p.city ?? ""} ${p.id}`}
                        onSelect={() => go(`/projects/${p.id}`)}
                        className="flex cursor-default items-center gap-3 rounded-lg px-3 py-2 text-sm data-[selected=true]:bg-accent"
                      >
                        <Building2 className="size-4 text-muted-foreground" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{p.name}</span>
                          <span className="block truncate text-xs text-muted-foreground">
                            {[p.client_name, p.city].filter(Boolean).join(" · ") || "—"}
                          </span>
                        </span>
                        {may(user, "see_cost") && <span className="tabular text-xs text-muted-foreground">{formatINRCompact(p.latest_total, "")}</span>}
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}
                <Command.Group heading="Go to" className="cmdk-group">
                  {NAV.filter((n) => !n.needs || may(user, n.needs)).map((n) => (
                    <Command.Item
                      key={n.href}
                      value={`page ${n.label}`}
                      onSelect={() => go(n.href)}
                      className="flex cursor-default items-center gap-3 rounded-lg px-3 py-2 text-sm data-[selected=true]:bg-accent"
                    >
                      <n.icon className="size-4 text-muted-foreground" />
                      <span className="flex-1">{n.label}</span>
                      <CornerDownLeft className="size-3.5 text-muted-foreground opacity-0 [[data-selected=true]_&]:opacity-100" />
                    </Command.Item>
                  ))}
                </Command.Group>
              </Command.List>
            </Command>
          </D.Content>
        </D.Portal>
      </D.Root>
    </>
  );
}
