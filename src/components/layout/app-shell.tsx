"use client";
import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import { ChevronRight, Menu } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { tokenStore } from "@/lib/api";
import { COPY_LABEL, cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Logo } from "@/components/common/logo";
import { NewProject, Sidebar, SidebarNav } from "./sidebar";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";
import { CommandSearch } from "./command-search";
import { Notifications } from "./notifications";
import { NAV, isActive } from "./nav";
import { HelpProvider } from "@/components/help/provider";

const COLLAPSE_KEY = "ce.sidebar.collapsed";

function subscribeNoop() {
  return () => {};
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { ready } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const hasToken = React.useSyncExternalStore(subscribeNoop, () => !!tokenStore.get(), () => false);
  const initialCollapsed = React.useSyncExternalStore(
    subscribeNoop,
    () => window.localStorage.getItem(COLLAPSE_KEY) === "1",
    () => false,
  );
  const [collapsedState, setCollapsed] = React.useState<boolean | null>(null);
  // the studio needs the width: there the menu starts folded
  const dashboard = pathname === "/dashboard";
  const area = NAV.find((item) => isActive(pathname, item.href, item.exact));
  const paper = /^\/documents\/[^/]+$/.test(pathname);
  const studio = paper || /^\/projects\/[^/]+\/plans\/./.test(pathname) || /^\/design\/./.test(pathname);
  const [studioMenu, setStudioMenu] = React.useState(false);
  const collapsed = studio ? !studioMenu : (collapsedState ?? initialCollapsed);
  const [mobileOpen, setMobileOpen] = React.useState(false);

  React.useEffect(() => {
    if (ready && !hasToken) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [ready, hasToken, router, pathname]);

  const toggle = () => {
    if (studio) return setStudioMenu((o) => !o);
    const next = !collapsed;
    setCollapsed(next);
    window.localStorage.setItem(COLLAPSE_KEY, next ? "1" : "0");
  };

  if (!ready || !hasToken) return <ShellSkeleton />;

  return (
    <HelpProvider>
    <div className="workspace flex min-h-screen">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>
      <Sidebar collapsed={collapsed} onToggle={toggle} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className={cn("workspace-header sticky top-0 z-30 flex items-center border-b", dashboard && "home-header", paper && "lg:hidden")}>
          <Button variant="ghost" size="icon-sm" className="size-10 lg:hidden" aria-expanded={mobileOpen} aria-label="Open menu" onClick={() => setMobileOpen(true)}>
            <Menu />
          </Button>
          {dashboard ? <h1 className="min-w-0 flex-1 truncate">Dashboard</h1> : (
            <nav aria-label="Workspace" className="flex min-w-0 flex-1 items-center gap-2 text-sm">
              <Link href="/dashboard" aria-label="Back to dashboard" className="hidden shrink-0 text-muted-foreground hover:text-foreground sm:block">Dashboard</Link>
              <ChevronRight className="hidden size-4 shrink-0 text-muted-foreground sm:block" />
              {area && <Link className="truncate font-semibold" href={area.href}>{area.label}</Link>}
            </nav>
          )}
          {COPY_LABEL && <span className="hidden rounded-full bg-warning-soft px-2.5 py-1 text-[11px] font-semibold text-warning-soft-foreground sm:inline">{COPY_LABEL}</span>}
          <CommandSearch />
          {!dashboard && <div className="hidden sm:block"><ThemeToggle /></div>}
          <Notifications />
          <UserMenu />
          {pathname !== "/projects" && !studio && <NewProject />}
        </header>
        <main id="main" className="flex min-w-0 flex-1 flex-col">
          {children}
        </main>
      </div>
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="side-menu w-72 max-w-[86vw] border-0 p-2 [&>button]:text-white [&>button]:hover:bg-white/10">
          <SheetTitle className="flex min-h-16 items-center px-3">
            <Logo className="w-40" />
          </SheetTitle>
          <SidebarNav onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>
    </div>
    </HelpProvider>
  );
}

export function ShellSkeleton() {
  return (
    <div className="flex min-h-screen" aria-busy>
      <div className="side-menu hidden w-(--rail-size) p-4 lg:block">
        <Skeleton className="h-8 w-36 bg-white/10" />
        <div className="mt-8 space-y-2">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-8 w-full bg-white/10" />
          ))}
        </div>
      </div>
      <div className="flex-1">
        <div className="h-14 border-b" />
        <div className="space-y-4 p-8">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-40 w-full" />
        </div>
      </div>
    </div>
  );
}
