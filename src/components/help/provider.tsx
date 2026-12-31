"use client";
// "Help" beside every page. What was typed stays while the panel is closed, so
// a person can look something up, or film the problem, and come back.
import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { LifeBuoy, LoaderCircle, Square } from "lucide-react";
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tooltip } from "@/components/ui/tooltip";
import { useBadge } from "@/hooks/help";
import { errorMessage } from "@/lib/api";
import { help } from "@/lib/help/api";
import { canCapture, FILM_SECONDS, record, screenshot, type Film } from "@/lib/help/capture";
import type { Guide } from "@/lib/help/guides";
import { here, watch } from "@/lib/help/trail";
import type { Context, Kind } from "@/lib/help/types";
import { areaOf } from "@/lib/help/words";
import { APP_NAME } from "@/lib/utils";
import { AskForm, EMPTY, Sent, type Draft } from "./ask-form";
import { Count } from "./bits";
import { usePicks } from "./files";
import { GuideSheet } from "./guide-view";

interface Help {
  ask: (d?: { kind?: Kind; title?: string }) => void;
  guide: (g: Guide) => void;
}
const HelpContext = React.createContext<Help | null>(null);
export function useHelp(): Help {
  const c = React.useContext(HelpContext);
  if (!c) throw new Error("useHelp must be used inside <HelpProvider>");
  return c;
}

export function HelpProvider({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const qc = useQueryClient();
  const [open, setOpen] = React.useState(false);
  const [film, setFilm] = React.useState<Film | "soon" | null>(null);
  const [guide, setGuide] = React.useState<Guide | null>(null);
  const [draft, setDraft] = React.useState<Draft>(EMPTY);
  const [context, setContext] = React.useState<Context>({});
  const picks = usePicks();
  const set = React.useCallback((d: Partial<Draft>) => setDraft((x) => ({ ...x, ...d })), []);
  React.useEffect(watch, []);

  const send = useMutation({
    mutationFn: () => {
      const { kind, title, text, impact, area, phone } = draft;
      return help.ask({ kind, title, text, impact, area, phone, context }, picks.list.map((p) => p.file));
    },
    onSuccess: () => {
      setDraft({ ...EMPTY, phone: draft.phone });
      picks.clear();
      void qc.invalidateQueries({ queryKey: ["help"] });
    },
  });
  const { reset, isSuccess } = send;

  const ask = React.useCallback((d: { kind?: Kind; title?: string } = {}) => {
    // the page the person came from is the one it is about
    setContext(here());
    setDraft((x) => ({ ...x, area: x.area || areaOf(window.location.pathname), kind: d.kind ?? x.kind, title: d.title ?? x.title }));
    if (isSuccess) reset();
    setOpen(true);
  }, [isSuccess, reset]);

  const shot = async () => {
    // the panel and its shade must not be in the picture
    setOpen(false);
    try {
      const f = await screenshot();
      if (f) picks.add([f]);
    } catch (e) {
      toast.error("The browser made no screenshot", { description: `${errorMessage(e)}. You can add a picture as a file.` });
    }
    setOpen(true);
  };
  const start = async () => {
    setOpen(false);
    try {
      const f = await record(() => setFilm("soon"));
      if (!f) return setOpen(true); // changed their mind
      setFilm(f);
      picks.add([await f.done]);
    } catch (e) {
      toast.error("The screen could not be recorded", { description: errorMessage(e) });
    }
    setFilm(null);
    setContext(here());
    setOpen(true);
  };
  const value = React.useMemo<Help>(() => ({ ask, guide: setGuide }), [ask]);

  return (
    <HelpContext.Provider value={value}>
      {children}
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent className="sm:max-w-xl">
          <SheetHeader className="p-5 pr-12 sm:px-6">
            <SheetTitle className="font-display text-xl">How can we help?</SheetTitle>
            <SheetDescription>Your message goes straight to the {APP_NAME} team.</SheetDescription>
          </SheetHeader>
          <SheetBody className="p-5 sm:p-6">
            {send.data ? (
              <div onClickCapture={(e) => (e.target as HTMLElement).closest("a") && setOpen(false)}>
                <Sent made={send.data} more={reset} />
              </div>
            ) : (
              <AskForm draft={draft} set={set} picks={picks} send={() => send.mutate()} sending={send.isPending} error={send.isError ? errorMessage(send.error) : null} context={context} openGuide={setGuide} capture={canCapture() ? { shot: () => void shot(), film: () => void start() } : undefined} />
            )}
          </SheetBody>
        </SheetContent>
      </Sheet>
      <GuideSheet guide={guide} close={() => setGuide(null)} signedIn ask={(g) => (setGuide(null), ask({ kind: "question", title: draft.title || g.title }))} />
      {film === "soon" && <Pill><LoaderCircle className="size-4 animate-spin" /> <span className="py-1.5 pr-3">Getting ready to record…</span></Pill>}
      {film && film !== "soon" && <Recording stop={film.stop} />}
      <News quiet={path.startsWith("/help")} />
    </HelpContext.Provider>
  );
}

function Pill({ children }: { children: React.ReactNode }) {
  return <div role="status" className="fixed bottom-5 left-1/2 z-[70] flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-3 rounded-full bg-[#14181c] py-1.5 pl-4 pr-1.5 text-sm text-white shadow-2xl ring-1 ring-white/15">{children}</div>;
}

function Recording({ stop }: { stop: () => void }) {
  const [s, setS] = React.useState(0);
  React.useEffect(() => {
    const t = setInterval(() => setS((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, []);
  return (
    <Pill>
      <span className="size-2.5 animate-pulse rounded-full bg-[#ff5147]" />
      <span>Recording. Show us the problem.</span>
      <span className="tabular text-white/70">{Math.max(0, FILM_SECONDS - s)} s left</span>
      <button type="button" onClick={stop} className="flex h-8 items-center gap-2 rounded-full bg-white px-3.5 font-semibold text-[#14181c] transition hover:bg-white/85"><Square className="size-3 fill-current" /> Stop</button>
    </Pill>
  );
}

/** A message when something new came in while the person works elsewhere. */
function News({ quiet }: { quiet: boolean }) {
  const { data } = useBadge();
  const router = useRouter();
  const before = React.useRef<{ mine: number; desk: number } | null>(null);
  React.useEffect(() => {
    if (!data) return;
    const b = before.current;
    before.current = data;
    if (!b || quiet) return;
    if (data.desk > b.desk) toast.info("Somebody asks for help", { action: { label: "Open", onClick: () => router.push("/help/desk") } });
    if (data.mine > b.mine) toast.info("There is an answer to your request", { action: { label: "Read", onClick: () => router.push("/help") } });
  }, [data, quiet, router]);
  return null;
}

export function HelpButton() {
  const { ask } = useHelp();
  const { data } = useBadge();
  const n = (data?.mine ?? 0) + (data?.desk ?? 0);
  return (
    <Tooltip content="Get help or report a problem" side="bottom">
      <button type="button" onClick={() => ask()} aria-label="Get help or report a problem" className="relative flex h-9 items-center gap-2 rounded-lg px-2.5 text-sm font-medium transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
        <LifeBuoy className="size-4" /> <span className="hidden sm:inline">Help</span>
        {n > 0 && <span className="absolute left-5 top-1.5 size-2 rounded-full bg-danger ring-2 ring-background" />}
      </button>
    </Tooltip>
  );
}

export function NavCount({ collapsed }: { collapsed?: boolean }) {
  const { data } = useBadge();
  const n = (data?.mine ?? 0) + (data?.desk ?? 0);
  if (!n) return null;
  return collapsed ? <span className="absolute right-2 top-1.5 size-2 rounded-full bg-danger" /> : <Count n={n} className="ml-auto" />;
}
