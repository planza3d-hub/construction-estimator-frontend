"use client";
import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { Menu } from "lucide-react";
import { useAuth } from "@/lib/auth";
import { tokenStore } from "@/lib/api";
import { APP_NAME, COPY_LABEL, cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { LogoMark } from "@/components/common/logo";
import { NewProject, Sidebar, SidebarNav } from "./sidebar";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";
import { CommandSearch } from "./command-search";
import { HelpButton, HelpProvider } from "@/components/help/provider";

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
  const paper = /^\/documents\/[^/]+$/.test(pathname);
  const studio = paper || /^\/design\/./.test(pathname);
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
    <div className="flex min-h-screen">
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:left-3 focus:top-3"
      >
        Skip to content
      </a>
      <Sidebar collapsed={collapsed} onToggle={toggle} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className={cn("sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur-md sm:px-6", paper && "lg:hidden")}>
          <Button variant="ghost" size="icon-sm" className="lg:hidden" aria-label="Open menu" onClick={() => setMobileOpen(true)}>
            <Menu />
          </Button>
          <div className="flex flex-1 items-center">
            <CommandSearch />
          </div>
          {COPY_LABEL && <span className="hidden rounded-full bg-warning-soft px-2.5 py-1 text-[11px] font-semibold text-warning-soft-foreground sm:inline">{COPY_LABEL}</span>}
          <HelpButton />
          <ThemeToggle />
          <UserMenu />
        </header>
        <main id="main" className="flex min-w-0 flex-1 flex-col">
          {children}
        </main>
      </div>
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="side-menu w-72 max-w-[80vw] border-0 p-4">
          <SheetTitle className="mb-6 flex items-center gap-2.5">
            <LogoMark /> {APP_NAME}
          </SheetTitle>
          <NewProject onNavigate={() => setMobileOpen(false)} />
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
      <div className="side-menu hidden w-60 p-4 lg:block">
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
