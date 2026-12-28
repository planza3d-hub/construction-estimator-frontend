"use client";
import * as React from "react";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Box, Check, CircleAlert, CircleCheck, CircleMinus, Compass as CompassIcon, Loader2, Minus, MousePointerClick, Plus, Sofa, X } from "lucide-react";
import { api } from "@/lib/api";
import { qk } from "@/lib/query-keys";
import { may, useAuth } from "@/lib/auth";
import { formatINRCompact, toNumber } from "@/lib/format";
import { DIR_WORD } from "@/lib/compass";
import { polygonArea } from "@/lib/geometry";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ExportMenu } from "@/components/design/export-menu";
import { areaText, intakeFor, sideDir, wishRoomOf, type Brief, type Choice, type Side, type Unit, type WishRoom } from "@/lib/planner";
import { mainRect, PlanDrawing, PlanThumb, sizeText } from "./plan-drawing";

const Building3D = dynamic(() => import("@/components/design/building-3d").then((m) => m.Building3D), {
  ssr: false,
  loading: () => (
    <div className="flex size-full items-center justify-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" /> Building the 3D model…
    </div>
  ),
});

/** What is special about an option, else where its kitchen lies. */
const optionName = (c: Choice) => c.labels[0] ?? `Kitchen ${c.vastu.find((v) => v.room.includes("itchen"))?.place ?? "in the middle"}`;

/** Vastu score as a ring; the figure stands inside it. */
export function ScoreRing({ score, size = 44 }: { score: number; size?: number }) {
  const r = 17;
  const c = 2 * Math.PI * r;
  const tone = score >= 75 ? "var(--success)" : score >= 50 ? "var(--warning)" : "var(--danger)";
  return (
    <svg viewBox="0 0 44 44" width={size} height={size} className="shrink-0" role="img" aria-label={`Vastu ${score} of 100`}>
      <circle cx="22" cy="22" r={r} fill="none" stroke="var(--muted)" strokeWidth="5" />
      <circle cx="22" cy="22" r={r} fill="none" stroke={tone} strokeWidth="5" strokeLinecap="round" strokeDasharray={`${(c * score) / 100} ${c}`} transform="rotate(-90 22 22)" />
      <text x="22" y="22.5" textAnchor="middle" dominantBaseline="central" fontSize="13" fontWeight="700" fill="var(--foreground)">
        {score}
      </text>
    </svg>
  );
}

export function OptionCard({ choice, letter, brief, unit, on, onPick }: { choice: Choice; letter: string; brief: Brief; unit: Unit; on: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      onClick={onPick}
      className={cn(
        "group flex w-44 shrink-0 snap-start flex-col overflow-hidden rounded-xl border-2 bg-card text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        on ? "border-brand shadow-lg" : "border-transparent ring-1 ring-border hover:-translate-y-0.5 hover:shadow-md",
      )}
    >
      <span className="flex h-28 w-full gap-1.5 bg-white p-2">
        {choice.plans.slice(0, 2).map((p) => (
          <span key={p.id || p.name} className="min-w-0 flex-1">
            <PlanThumb plan={p} plot={{ width: brief.plot_width, depth: brief.plot_depth, facing: brief.facing }} />
          </span>
        ))}
      </span>
      <span className="flex w-full flex-1 items-center gap-2 border-t p-2.5">
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[13px] font-semibold leading-tight">
            {letter}. {optionName(choice)}
          </span>
          <span className="tabular block text-xs text-muted-foreground">{areaText(choice.built_up, unit)}</span>
        </span>
        {brief.vastu && (
          <span className="flex shrink-0 flex-col items-center" title={`Vastu ${choice.vastu_score} of 100`}>
            <ScoreRing score={choice.vastu_score} size={34} />
            <span className="text-[10px] leading-tight text-muted-foreground" aria-hidden>Vastu</span>
          </span>
        )}
      </span>
    </button>
  );
}

function RoomBar({ name, room, floor, unit, brief, area, size, busy, onChange, onClose }: { room: WishRoom | null; floor: string; unit: Unit; brief: Brief; area: number; size: string; busy: boolean; onChange: (r: WishRoom, c: { by?: number; side?: Side }) => void; onClose: () => void; name: string }) {
  const ARROW: Record<Side, React.ReactNode> = { front: <ArrowDown />, back: <ArrowUp />, left: <ArrowLeft />, right: <ArrowRight /> };
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border bg-card p-3 shadow-lg" role="region" aria-label="Change this room">
      <div className="min-w-32">
        <p className="text-sm font-semibold">{name}</p>
        <p className="tabular text-xs text-muted-foreground">
          {size} · {areaText(area, unit)} · {floor}
        </p>
      </div>
      {room ? (
        <>
          <div className="flex gap-1.5">
            {room !== "stairs" && (
              <>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => onChange(room, { by: 1 })}>
                  <Plus /> Bigger
                </Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => onChange(room, { by: -1 })}>
                  <Minus /> Smaller
                </Button>
              </>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-muted-foreground">Move to the</span>
            {(["front", "back", "left", "right"] as Side[]).map((s) => (
              <Button key={s} size="sm" variant="outline" disabled={busy} onClick={() => onChange(room, { side: s })} title={`${DIR_WORD[sideDir(brief.facing, s)]} side`}>
                {ARROW[s]} <span className="capitalize">{s}</span>
              </Button>
            ))}
          </div>
        </>
      ) : (
        <p className="text-xs text-muted-foreground">Passages follow from the rooms around them.</p>
      )}
      <Button size="icon-sm" variant="ghost" className="ml-auto" onClick={onClose} aria-label="Close">
        <X />
      </Button>
    </div>
  );
}

const MARK = {
  good: { icon: CircleCheck, cls: "text-success", word: "Good" },
  fair: { icon: CircleMinus, cls: "text-warning", word: "Acceptable" },
  avoid: { icon: CircleAlert, cls: "text-danger", word: "Better avoided" },
} as const;

export function OptionDetail({
  choice,
  letter,
  brief,
  farLimit,
  unit,
  busy,
  onRoomChange,
  onUse,
  onThree,
}: {
  choice: Choice;
  letter: string;
  brief: Brief;
  /** What is allowed here; null = not known. */
  farLimit: number | null;
  unit: Unit;
  busy: boolean;
  onRoomChange: (r: WishRoom, c: { by?: number; side?: Side }, name: string) => void;
  onUse?: () => void;
  /** The 3D view opened or closed: it wants the whole width. */
  onThree: (on: boolean) => void;
}) {
  const { user } = useAuth();
  const [view, setView] = React.useState("0");
  const [zones, setZones] = React.useState(false);
  const [furniture, setFurniture] = React.useState(true);
  const [picked, setPicked] = React.useState<string | null>(null);
  const defaults = useQuery({ queryKey: qk.defaults("independent_house"), queryFn: () => api.reference.defaults("independent_house"), staleTime: Infinity });
  const intake = React.useMemo(() => (defaults.data ? intakeFor(defaults.data, brief, choice) : null), [defaults.data, brief, choice]);
  const cost = useQuery({
    queryKey: qk.planner.cost(JSON.stringify(choice.saved), [brief.state_code, brief.city, brief.lift]),
    queryFn: () => api.estimates.preview(intake!, choice.plans),
    enabled: !!intake && !!brief.city && may(user, "see_cost"),
    staleTime: Infinity,
    retry: false,
  });
  const total = toNumber(cost.data?.summary.grand_total ?? null);

  const three = view === "3d";
  const stage = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    onThree(three);
    if (!three) return;
    // the page has just become wider: then bring the whole view on screen
    const t = setTimeout(() => stage.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
    return () => (clearTimeout(t), onThree(false));
  }, [three, onThree]);
  const floor = three ? null : (choice.plans[Number(view)] ?? choice.plans[0]);
  const room = floor?.rooms.find((r) => r.id === picked) ?? null;
  const plot = { width: brief.plot_width, depth: brief.plot_depth, facing: brief.facing };
  const failed = choice.checks.filter((c) => !c.ok).length;

  return (
    <div className="@container overflow-clip rounded-2xl border bg-card shadow-sm">
      <div className="flex flex-wrap items-center gap-2 border-b p-3">
        <h3 className="mr-auto text-base font-semibold">
          Option {letter}
          <span className="ml-2 text-sm font-normal text-muted-foreground">{choice.labels.join(" · ") || optionName(choice)}</span>
        </h3>
        <ExportMenu plan={floor ?? choice.plans[0]} allPlans={choice.plans} project={`Option ${letter}`} />
        {onUse && (
          <Button size="sm" onClick={onUse}>
            <Check /> Use this plan
          </Button>
        )}
      </div>
      <div className={cn("grid", !three && "@2xl:grid-cols-[minmax(0,1fr)_16rem] @4xl:grid-cols-[minmax(0,1fr)_20rem]")}>
        <div ref={stage} className="relative min-w-0 scroll-mt-14">
          <div className="flex flex-wrap items-center gap-2 p-3">
            <Segmented
              value={view}
              onChange={(v) => (setView(v), setPicked(null))}
              aria-label="Floor"
              options={[...choice.plans.map((p, i) => ({ value: String(i), label: p.name })), { value: "3d", label: "3D", icon: <Box /> }]}
            />
            {!three && (
              <div className="ml-auto flex gap-1.5">
                <Button size="xs" variant={furniture ? "soft" : "ghost"} aria-pressed={furniture} onClick={() => setFurniture(!furniture)}>
                  <Sofa /> Furniture
                </Button>
                <Button size="xs" variant={zones ? "soft" : "ghost"} aria-pressed={zones} onClick={() => setZones(!zones)}>
                  <CompassIcon /> Vastu zones
                </Button>
              </div>
            )}
          </div>
          {three ? (
            <div className="h-[max(26rem,min(54rem,calc(100dvh-8.25rem)))] border-t">
              <Building3D plans={choice.plans} intake={intake} title={`Option ${letter}`} visitor />
            </div>
          ) : (
            floor && (
              <>
                <div className="h-[min(44rem,72vh,120vw)] bg-[#fbfbf9] p-2">
                  <PlanDrawing plan={floor} plot={plot} house={choice.house} unit={unit} furniture={furniture} zones={zones} picked={room?.id} onRoom={(r) => setPicked(r.id === picked ? null : r.id)} />
                </div>
                <div className={cn("p-3", room && "sticky bottom-0 z-10")}>
                  {room ? (
                    <RoomBar
                      name={room.name}
                      room={wishRoomOf(room)}
                      floor={floor.name}
                      unit={unit}
                      brief={brief}
                      area={polygonArea(room.polygon)}
                      size={sizeText(mainRect(room.polygon), unit)}
                      busy={busy}
                      onChange={(r, c) => onRoomChange(r, c, room.name)}
                      onClose={() => setPicked(null)}
                    />
                  ) : (
                    <p className="flex items-center gap-2 text-xs text-muted-foreground">
                      <MousePointerClick className="size-4" /> Click a room to make it bigger, smaller or move it. The yellow line is the main door.
                    </p>
                  )}
                </div>
              </>
            )
          )}
        </div>

        <aside className="min-w-0 border-t @2xl:border-l @2xl:border-t-0" aria-label="About this option">
          <dl className="grid grid-cols-2 gap-px bg-border">
            <Fact label="Built-up area" value={areaText(choice.built_up, unit)} />
            <Fact label="Plot covered" value={`${choice.cover}%`} />
            {choice.far !== undefined && (
              <div className="col-span-2 bg-card p-3">
                <dt className="text-xs text-muted-foreground">FAR used</dt>
                <dd className="tabular mt-0.5 text-lg font-semibold">
                  {choice.far.toFixed(2)}
                  {farLimit !== null && <span className="text-[13px] font-normal text-muted-foreground"> of {farLimit} allowed</span>}
                </dd>
              </div>
            )}
            {may(user, "see_cost") && (
              <div className="col-span-2 bg-card p-3">
                <dt className="text-xs text-muted-foreground">Approximate cost</dt>
                <dd className="tabular mt-0.5 text-lg font-semibold">
                  {!brief.city ? (
                    <span className="text-[13px] font-normal text-muted-foreground">Choose the city to see it</span>
                  ) : cost.isError || (cost.data && !total) ? (
                    <span className="text-[13px] font-normal text-muted-foreground">Not available for this place yet</span>
                  ) : total ? (
                    <>
                      {formatINRCompact(total)}
                      <span className="block text-xs font-normal text-muted-foreground">{cost.data?.issues.some((i) => i.message.includes("SAMPLE")) ? "with sample rates, until yours are on the Rates page" : "at your rates, measured on this drawing"}</span>
                    </>
                  ) : (
                    <span className="inline-flex items-center gap-2 text-[13px] font-normal text-muted-foreground">
                      <Loader2 className="size-3.5 animate-spin" /> Working it out…
                    </span>
                  )}
                </dd>
              </div>
            )}
          </dl>
          <Tabs defaultValue="rooms" className="border-t p-3">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="rooms">Rooms</TabsTrigger>
              <TabsTrigger value="vastu">Vastu</TabsTrigger>
              <TabsTrigger value="checks">Checks</TabsTrigger>
            </TabsList>
            <TabsContent value="rooms" className="mt-3 space-y-4">
              {choice.plans.map((p, i) => (
                <div key={p.name}>
                  <p className="mb-1 text-xs font-semibold text-muted-foreground">{p.name}</p>
                  <ul>
                    {[...p.rooms]
                      .sort((a, b) => polygonArea(b.polygon) - polygonArea(a.polygon))
                      .map((r) => (
                        <li key={r.id}>
                          <button
                            type="button"
                            onClick={() => (setView(String(i)), setPicked(r.id))}
                            className={cn("flex w-full items-baseline justify-between gap-3 rounded-md px-2 py-1 text-left text-[13px] transition hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", picked === r.id && view === String(i) && "bg-primary-soft text-primary-soft-foreground")}
                          >
                            <span className="truncate">{r.name}</span>
                            <span className="tabular shrink-0 text-xs text-muted-foreground">{sizeText(mainRect(r.polygon), unit)}</span>
                          </button>
                        </li>
                      ))}
                  </ul>
                </div>
              ))}
            </TabsContent>
            <TabsContent value="vastu" className="mt-3">
              <div className="mb-3 flex items-center gap-3">
                <ScoreRing score={choice.vastu_score} size={56} />
                <p className="text-xs text-muted-foreground">
                  {brief.vastu ? "How well the rooms lie in their directions, the main door and the kitchen counting most." : "You did not ask for vastu. This is how the plan would do."}
                </p>
              </div>
              <ul className="space-y-2.5">
                {[...choice.vastu]
                  .sort((a, b) => ["avoid", "fair", "good"].indexOf(b.mark) - ["avoid", "fair", "good"].indexOf(a.mark))
                  .map((v, i) => {
                    const m = MARK[v.mark];
                    return (
                      <li key={i} className="flex gap-2 text-[13px]">
                        <m.icon className={cn("mt-0.5 size-4 shrink-0", m.cls)} aria-label={m.word} />
                        <span className="min-w-0">
                          <span className="font-medium">{v.room}</span> <span className="text-muted-foreground">in the {v.place}</span>
                          <span className="block text-xs text-muted-foreground">
                            {v.why}
                            {choice.plans.length > 1 && ` · ${v.floor}`}
                          </span>
                        </span>
                      </li>
                    );
                  })}
              </ul>
            </TabsContent>
            <TabsContent value="checks" className="mt-3">
              <p className="mb-2 text-xs text-muted-foreground">
                {failed ? `${failed} of ${choice.checks.length} checks need a look.` : `All ${choice.checks.length} checks passed, measured again on the finished drawing.`}
              </p>
              <ul className="space-y-2">
                {choice.checks.map((c) => (
                  <li key={c.text} className="flex gap-2 text-[13px]">
                    {c.ok ? <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-label="Passed" /> : <CircleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-label="Not passed" />}
                    {c.text}
                  </li>
                ))}
              </ul>
              {choice.notes.length > 0 && (
                <ul className="mt-3 list-disc space-y-1.5 border-t pl-4 pt-3 text-xs text-muted-foreground">
                  {choice.notes.map((n) => (
                    <li key={n}>{n}</li>
                  ))}
                </ul>
              )}
              <p className="mt-3 border-t pt-3 text-xs text-muted-foreground">An architect and a structural engineer should sign the final drawings, and the local office must approve them.</p>
            </TabsContent>
          </Tabs>
        </aside>
      </div>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-card p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="tabular mt-0.5 text-base font-semibold">{value}</dd>
    </div>
  );
}
