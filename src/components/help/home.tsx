"use client";
import * as React from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ArrowUpRight, Boxes, Calculator, CornerDownLeft, HardHat, KeyRound, PencilRuler, Rocket, Search, Share2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ErrorState } from "@/components/ui/states";
import { PageContainer } from "@/components/layout/page";
import { useMine } from "@/hooks/help";
import { api } from "@/lib/api";
import { formatRelative } from "@/lib/format";
import { find, GUIDES, TOPICS, type Guide, type Topic } from "@/lib/help/guides";
import type { Row } from "@/lib/help/types";
import { KINDS, kindOf } from "@/lib/help/words";
import { cn } from "@/lib/utils";
import { HelpTabs, StateBadge } from "./bits";
import { useHelp } from "./provider";

export const TOPIC_ICON: Record<Topic, typeof Rocket> = { start: Rocket, plans: PencilRuler, design: Boxes, cost: Calculator, site: HardHat, share: Share2, account: KeyRound };

/** The search of the guides; the list can be walked with the arrow keys. */
export function GuideSearch({ open, ask }: { open: (g: Guide) => void; ask: (q: string) => void }) {
  const [q, setQ] = React.useState("");
  const [at, setAt] = React.useState(0);
  const [shown, setShown] = React.useState(false);
  const list = React.useMemo(() => find(q, 6), [q]);
  const typed = q.trim().length > 1;
  const pick = (i: number) => (setShown(false), i < list.length ? open(list[i]) : ask(q.trim()));
  const row = "flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm";
  return (
    <div className="relative" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setShown(false)}>
      <Search className="pointer-events-none absolute left-5 top-1/2 z-10 size-5 -translate-y-1/2 text-[#596069]" />
      <input
        type="search"
        role="combobox"
        aria-expanded={shown && typed}
        aria-controls="guide-hits"
        aria-activedescendant={shown && typed ? `guide-hit-${at}` : undefined}
        aria-label="Search the guides"
        value={q}
        onFocus={() => setShown(true)}
        onChange={(e) => (setQ(e.target.value), setAt(0), setShown(true))}
        onKeyDown={(e) => {
          if (e.key === "Escape") setShown(false);
          if (!typed) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setAt((i) => (i + (e.key === "ArrowDown" ? 1 : list.length)) % (list.length + 1));
          }
          if (e.key === "Enter") {
            // or the same key press also lands on the panel that opens
            e.preventDefault();
            pick(at);
          }
        }}
        placeholder="Search: import a drawing, own rates, password"
        className="h-14 w-full rounded-2xl bg-white pl-13 pr-5 text-base text-[#14181c] shadow-xl outline-none transition placeholder:text-[#596069] focus-visible:ring-4 focus-visible:ring-brand/60 [&::-webkit-search-cancel-button]:hidden"
      />
      <AnimatePresence>
        {shown && typed && (
          <motion.ul id="guide-hits" role="listbox" aria-label="Guides" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.14 }} className="absolute inset-x-0 top-full z-20 mt-2 rounded-2xl border bg-popover p-1.5 text-popover-foreground shadow-2xl">
            {list.map((g, i) => {
              const Icon = TOPIC_ICON[g.topic];
              return (
                <li key={g.id} id={`guide-hit-${i}`} role="option" aria-selected={i === at}>
                  <button type="button" tabIndex={-1} onPointerEnter={() => setAt(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(i)} className={cn(row, i === at && "bg-accent")}>
                    <Icon className="size-4 text-muted-foreground" /> <span className="flex-1 font-medium">{g.title}</span> {i === at && <CornerDownLeft className="size-3.5 text-muted-foreground" />}
                  </button>
                </li>
              );
            })}
            {!list.length && <li className="px-3 py-3 text-sm text-muted-foreground">No guide about this yet.</li>}
            <li id={`guide-hit-${list.length}`} role="option" aria-selected={at === list.length} className="mt-1 border-t pt-1">
              <button type="button" tabIndex={-1} onPointerEnter={() => setAt(list.length)} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(list.length)} className={cn(row, at === list.length && "bg-accent")}>
                <ArrowUpRight className="size-4 text-muted-foreground" /> <span className="flex-1">Ask us: <span className="font-medium">“{q.trim()}”</span></span>
              </button>
            </li>
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

/** A plan of a house whose middle room is a speech bubble; it draws itself once. */
export function PlanBubble({ className }: { className?: string }) {
  const line = (d: string, i: number, width = 2) => <motion.path key={d} d={d} strokeWidth={width} initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={{ pathLength: { duration: 1.1, delay: 0.12 * i, ease: "easeInOut" }, opacity: { duration: 0.01, delay: 0.12 * i } }} />;
  return (
    <svg viewBox="0 0 360 260" fill="none" stroke="currentColor" strokeLinejoin="round" strokeLinecap="round" className={className} aria-hidden>
      {["M20 20H250M290 20H340V240H210M170 240H20V20", "M20 104H78M116 104H132M132 20V62M340 96H262M228 20V60", "M20 176H70M108 176H132V240M262 240V206M262 168V150H340"].map((d, i) => line(d, i, 5))}
      {["M250 20A40 40 0 0 1 290 60V20", "M170 240A40 40 0 0 1 210 200V240", "M78 104A38 38 0 0 1 116 66V104", "M70 176A38 38 0 0 1 108 138V176"].map((d, i) => line(d, i + 3, 1.25))}
      {["M34 34h52v30H34zM34 42h52", "M298 164h28v52h-28zM298 190h28", "M36 192h30v34H36zM51 192v34", "M304 74h24v14h-24z"].map((d, i) => line(d, i + 5, 1.25))}
      <motion.g initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: 1.1, type: "spring", stiffness: 220, damping: 15 }} style={{ transformOrigin: "190px 130px" }}>
        <path d="M160 88h64a18 18 0 0 1 18 18v30a18 18 0 0 1-18 18h-30l-22 20v-20h-12a18 18 0 0 1-18-18v-30a18 18 0 0 1 18-18Z" fill="var(--brand)" stroke="none" />
        {[174, 192, 210].map((x) => <circle key={x} cx={x} cy="121" r="4.5" fill="#14181c" stroke="none" />)}
      </motion.g>
    </svg>
  );
}

const PARTS: Record<string, string> = { identity: "Sign-in", projects: "Projects", cad: "Reading drawings", pricing: "Rates", estimation: "Estimates", design: "Room concepts", marketing: "Marketing", works: "Sites", planner: "Plan maker", documents: "Documents", visits: "Property visits", trends: "Trends", support: "Help center", structure: "Structure" };

/** Asked from the server now, so nobody reports what we already see. */
function Running() {
  const { data, isError } = useQuery({ queryKey: ["health"], queryFn: api.health, refetchInterval: 60_000, retry: false });
  const down = Object.entries(data?.services ?? {}).filter(([, up]) => !up).map(([k]) => PARTS[k] ?? k);
  if (!data && !isError) return null;
  const bad = isError || down.length > 0;
  return (
    <p role="status" className="flex items-center gap-2.5 text-sm text-white/75">
      <span className="relative flex size-2.5"><span className={cn("absolute inset-0 rounded-full", bad ? "bg-[#ff6b5e]" : "bg-[#4cc38a]")} />{!bad && <span className="absolute inset-0 animate-ping rounded-full bg-[#4cc38a] [animation-iteration-count:3]" />}</span>
      {isError ? "The server does not answer right now" : bad ? `Not working right now: ${down.join(", ")}` : "All parts of the app are working"}
    </p>
  );
}

function Mine({ rows }: { rows: Row[] }) {
  const [all, setAll] = React.useState(false);
  // a new answer is never hidden behind older requests
  const sorted = [...rows].sort((a, b) => Number(b.news) - Number(a.news));
  const shown = all ? sorted : sorted.slice(0, 5);
  return (
    <>
      <ul className="divide-y overflow-hidden rounded-2xl border bg-card">
        {shown.map((r) => {
          const Icon = kindOf(r.kind).icon;
          return (
            <li key={r.id}>
              <Link href={`/help/${r.id}`} className="group flex items-center gap-4 px-4 py-3.5 transition hover:bg-accent/60 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:px-5">
                <span className="relative flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted"><Icon className="size-4" />{r.news && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-danger ring-2 ring-card" />}</span>
                <span className="min-w-0 flex-1">
                  <span className={cn("block truncate text-[15px]", r.news ? "font-semibold" : "font-medium")}>{r.title}</span>
                  <span className="block truncate text-[13px] text-muted-foreground">{r.last?.by === "team" ? `${r.last.name}: ${r.last.text || "sent a file"}` : `#${r.number}, ${formatRelative(r.updated_at)}`}</span>
                </span>
                {r.news ? <Badge variant="danger">New answer</Badge> : <StateBadge state={r.state} />}
                <ArrowRight className="hidden size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 sm:block" />
              </Link>
            </li>
          );
        })}
      </ul>
      {rows.length > 5 && <Button variant="ghost" size="sm" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${rows.length}`}</Button>}
    </>
  );
}

export function Guides({ open }: { open: (g: Guide) => void }) {
  const [topic, setTopic] = React.useState<Topic>("start");
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-8">
      <div role="tablist" aria-label="Topics" aria-orientation="vertical" className="flex gap-1 overflow-x-auto pb-1 [scrollbar-width:none] lg:flex-col lg:pb-0">
        {TOPICS.map((t) => {
          const [on, Icon] = [t.id === topic, TOPIC_ICON[t.id]];
          return (
            <button key={t.id} type="button" role="tab" id={`topic-${t.id}`} aria-selected={on} aria-controls="topic-guides" onClick={() => setTopic(t.id)} className={cn("relative flex shrink-0 items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", !on && "hover:bg-accent")}>
              {on && <motion.span layoutId="help-topic" transition={{ type: "spring", stiffness: 480, damping: 40 }} className="absolute inset-0 rounded-xl bg-primary-soft" />}
              <Icon className={cn("relative size-4 shrink-0", on ? "text-primary-soft-foreground" : "text-muted-foreground")} />
              <span className={cn("relative whitespace-nowrap text-sm font-medium", on && "text-primary-soft-foreground")}>{t.name}</span>
            </button>
          );
        })}
      </div>
      <motion.div key={topic} id="topic-guides" role="tabpanel" aria-labelledby={`topic-${topic}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}>
        <p className="mb-2 text-sm text-muted-foreground">{TOPICS.find((t) => t.id === topic)?.text}</p>
        <ul className="divide-y border-y">
          {GUIDES.filter((g) => g.topic === topic).map((g) => (
            <li key={g.id}>
              <button type="button" onClick={() => open(g)} className="group flex w-full items-center gap-4 py-4 text-left focus-visible:outline-2 focus-visible:outline-ring">
                <span className="min-w-0 flex-1"><span className="block text-[15px] font-medium underline-offset-4 group-hover:underline">{g.title}</span><span className="block truncate text-[13px] text-muted-foreground">{g.steps.length} steps. {g.steps[0]}</span></span>
                <ArrowRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-1" />
              </button>
            </li>
          ))}
        </ul>
      </motion.div>
    </div>
  );
}

export function HelpHome() {
  const { ask, guide } = useHelp();
  const mine = useMine();
  return (
    <PageContainer className="max-w-6xl space-y-12">
      <div className="space-y-6">
        <HelpTabs />
        <section className="side-menu relative rounded-3xl px-6 pb-24 pt-10 sm:px-12 sm:pb-28 sm:pt-14">
          <div className="grid items-center gap-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="space-y-6">
              <h1 className="text-balance text-4xl font-extrabold leading-[1.05] tracking-[-0.035em] sm:text-5xl">How can we help?</h1>
              <GuideSearch open={guide} ask={(title) => ask({ kind: "question", title })} />
              <Running />
            </div>
            <PlanBubble className="hidden w-full text-white/45 lg:block" />
          </div>
        </section>
        <div className="relative -mt-14 grid gap-3 px-4 sm:-mt-16 sm:grid-cols-2 sm:px-8 lg:grid-cols-4">
          {KINDS.map((k, i) => (
            <motion.button key={k.id} type="button" onClick={() => ask({ kind: k.id })} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 * i, duration: 0.35, ease: [0.2, 0.9, 0.25, 1] }} className={cn("group flex items-start gap-4 rounded-2xl border p-5 text-left shadow-md transition-shadow hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring lg:flex-col lg:gap-8", i === 0 ? "border-transparent bg-brand text-brand-foreground" : "bg-card")}>
              <k.icon className="size-6 shrink-0 transition-transform group-hover:-rotate-6 group-hover:scale-110" />
              <span><span className="block font-semibold">{k.long}</span><span className={cn("mt-1 block text-[13px] leading-snug", i === 0 ? "text-brand-foreground/80" : "text-muted-foreground")}>{k.text}</span></span>
            </motion.button>
          ))}
        </div>
      </div>

      {mine.isError ? <ErrorState compact error={mine.error} onRetry={() => void mine.refetch()} /> : (mine.isPending || mine.data.length > 0) && (
        <section aria-labelledby="mine" className="space-y-3">
          <h2 id="mine" className="font-display text-xl font-semibold tracking-tight">Your requests</h2>
          {mine.data ? <Mine rows={mine.data} /> : <Skeleton className="h-36 rounded-2xl" />}
        </section>
      )}

      <section aria-labelledby="guides" className="space-y-5">
        <h2 id="guides" className="font-display text-xl font-semibold tracking-tight">Guides</h2>
        <Guides open={guide} />
      </section>
    </PageContainer>
  );
}
