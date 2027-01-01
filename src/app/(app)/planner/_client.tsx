"use client";
import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowUp, ChevronLeft, ChevronRight, PanelLeftClose, PanelLeftOpen, RefreshCw, Sparkles, Wand2, X } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import { qk } from "@/lib/query-keys";
import { canEdit, useAuth } from "@/lib/auth";
import { DIR_WORD } from "@/lib/compass";
import { freeName } from "@/lib/new-project";
import { useEnquiry } from "@/lib/marketing/hooks";
import { useProjects } from "@/hooks/queries";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { BriefForm } from "@/components/planner/brief-form";
import { OptionCard, OptionDetail } from "@/components/planner/option-detail";
import { SiteSketch } from "@/components/planner/plan-drawing";
import {
  areaText, briefProblem, fillBrief, groundFor, limitsFor, ownIn, type Auto, briefText, DEFAULT_BRIEF, intakeFor, keepBrief, loadBrief, plotText, roomChange, wishText, withWish,
  type Advice, type Brief, type Choice, type Saved, type Suggestion, type Unit, type WishRoom,
} from "@/lib/planner";

/** One round of suggestions; the client can go back to earlier ones. */
interface Round {
  seed: number;
  brief: Brief;
  own: Auto[];
  result: Suggestion;
  picked: string;
  /** What Claude made of the client's words. */
  understood: string[];
  notPossible: string[];
  /** What a change of one room did to it. */
  done?: string;
}
interface Ask {
  brief: Brief;
  own?: Auto[];
  from?: Saved;
  /** The seed an advice was tested with: the same one gives the same plans. */
  seed?: number;
  /** Other plans for the same wishes. */
  others?: boolean;
  words?: string;
  room?: { was: Choice; name: string; wish: WishRoom; sized: boolean };
}

// kept while the client looks at another page
let kept: { rounds: Round[]; at: number } = { rounds: [], at: 0 };
const newSeed = () => Math.floor(Math.random() * 1e9);
const LETTERS = "ABCDEFGH";

const same = (a: Brief, b: Brief) => JSON.stringify({ ...a, wishes: [] }) === JSON.stringify({ ...b, wishes: [] });

export default function PlanMaker() {
  const { user } = useAuth();
  const [start] = React.useState(() => (typeof window === "undefined" ? { brief: DEFAULT_BRIEF, unit: "ft" as Unit, own: [] as Auto[] } : loadBrief()));
  const [typed, setTyped] = React.useState<Brief>(kept.rounds[kept.at]?.brief ?? start.brief);
  // what the client chose; the rest follows from the plot and the wanted area
  const [own, setOwn] = React.useState<Auto[]>(kept.rounds[kept.at]?.own ?? start.own);
  const [unit, setUnit] = React.useState<Unit>(start.unit);
  const [words, setWords] = React.useState("");
  const [rounds, setRounds] = React.useState(kept.rounds);
  const [at, setAt] = React.useState(kept.at);
  const [formWanted, setFormOpen] = React.useState(true);
  // the 3D view gets the whole width
  const [three, setThree] = React.useState(false);
  const formOpen = formWanted && !three;
  const [using, setUsing] = React.useState<Choice | null>(null);
  const top = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => void (kept = { rounds, at }), [rounds, at]);

  const place = { state_code: typed.state_code, city: typed.city, plot_width: typed.plot_width, plot_depth: typed.plot_depth, floors: typed.floors, facing: typed.facing, road_width: typed.road_width };
  const badPlot = briefProblem({ ...typed, built_up: null });
  const rules = useQuery({ queryKey: qk.planner.rules(place), queryFn: () => api.planner.rules(place), enabled: !badPlot, staleTime: Infinity, placeholderData: keepPreviousData });
  const ruled = typed.setbacks ?? rules.data?.setbacks;
  const problem = badPlot ?? (ruled && groundFor(typed, ruled) <= 0 ? "The setbacks leave no room for a house. Make them smaller." : null);
  const limits = React.useMemo(() => limitsFor(typed, rules.data), [typed, rules.data]);
  const brief = React.useMemo(() => fillBrief(typed, own, ruled, limits), [typed, own, ruled, limits]);
  const take = (b: Brief, by: Auto[]) => {
    setTyped(b);
    setOwn(by);
  };
  React.useEffect(() => keepBrief(brief, unit, own), [brief, unit, own]);
  const status = useQuery({ queryKey: qk.planner.status, queryFn: api.planner.status, staleTime: 60_000 });

  const round = rounds[at] as Round | undefined;
  const make = useMutation({
    mutationFn: async (ask: Ask): Promise<Round> => {
      const seed = ask.seed ?? newSeed();
      let { brief: b } = ask;
      let understood: string[] = [];
      let notPossible: string[] = [];
      if (ask.words?.trim()) {
        const r = await api.planner.read(b, ask.words.trim());
        b = r.brief;
        understood = r.understood;
        notPossible = r.not_possible;
      }
      const result = await api.planner.suggest(b, seed, ask.from);
      if (ask.others && !result.choices.length) throw new Error("No other plans turned up this time. Try once more, or change a wish.");
      return { seed, brief: b, own: ownIn(b, ask.own ?? own, result.setbacks, limitsFor(b, result.usual)), result, picked: result.choices[0]?.id ?? "", understood, notPossible, done: ask.room && result.choices[0] ? roomChange(ask.room, result.choices[0], unit) : undefined };
    },
    onSuccess: (r) => {
      const list = [...rounds.slice(0, at + 1), r].slice(-12);
      setRounds(list);
      setAt(list.length - 1);
      take(r.brief, r.own);
      setWords("");
      top.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    },
    onError: (e) => toast.error("Couldn't make the floor plans", { description: errorMessage(e) }),
  });

  const choice = round?.result.choices.find((c) => c.id === round.picked) ?? round?.result.choices[0];
  const letter = round && choice ? LETTERS[round.result.choices.indexOf(choice)] : "";
  const stale = !!round && !same(brief, round.brief);
  const mayMake = canEdit(user);
  const go = (n: number) => {
    setAt(n);
    take(rounds[n].brief, rounds[n].own);
  };
  const setPicked = (id: string) => setRounds((l) => l.map((r, i) => (i === at ? { ...r, picked: id } : r)));
  // a change keeps to the option being looked at
  const revise = (b: Brief, w?: string) => make.mutate({ brief: b, words: w, from: choice?.saved });
  const setbacks = ruled ?? round?.result.setbacks ?? { front: 0, back: 0, left: 0, right: 0 };
  const plot = { width: brief.plot_width, depth: brief.plot_depth, facing: brief.facing };

  return (
    <div className="mx-auto w-full max-w-[1760px] px-4 py-5 sm:px-6">
      <header className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[1.75rem] font-extrabold tracking-[-0.035em] sm:text-4xl">Plan maker</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">Tell us about the site and the family. You get complete floor plans to compare, change and open in the design studio.</p>
        </div>
        {round && !three && (
          <Button variant="outline" size="sm" className="hidden lg:inline-flex" onClick={() => setFormOpen(!formOpen)}>
            {formOpen ? <PanelLeftClose /> : <PanelLeftOpen />} {formOpen ? "Hide the form" : "Show the form"}
          </Button>
        )}
      </header>

      <div className={cn("grid items-start gap-6", formOpen && "lg:grid-cols-[23.5rem_minmax(0,1fr)]")}>
        <form
          className={cn("overflow-hidden rounded-2xl border bg-card shadow-sm lg:sticky lg:top-[4.25rem] lg:flex lg:flex-col", round ? "lg:max-h-[calc(100dvh-5.5rem)]" : "lg:max-h-[max(24rem,calc(100dvh-12rem))]", !formOpen && "lg:hidden")}
          onSubmit={(e) => {
            e.preventDefault();
            if (!problem && mayMake && !make.isPending) make.mutate({ brief, words });
          }}
        >
          <div className="min-h-0 flex-1 lg:overflow-y-auto">
            <BriefForm brief={brief} set={(c, by) => take({ ...brief, ...c }, by ?? own)} own={own} setbacks={ruled} unit={unit} setUnit={setUnit} usual={rules.data} limits={limits} words={words} setWords={setWords} wordsReady={!!status.data?.words} vastuNote={status.data?.vastu_note} />
          </div>
          <div className="sticky bottom-0 border-t bg-card p-4">
            {problem && <p className="mb-2 text-xs font-medium text-danger" role="alert">{problem}</p>}
            {!problem && <p className="mb-2 truncate text-center text-xs text-muted-foreground" title={briefText(brief, unit)}>{briefText(brief, unit)}</p>}
            <Button type="submit" size="lg" className="h-12 w-full text-base" loading={make.isPending} disabled={!!problem || !mayMake}>
              {!make.isPending && <Wand2 />} {make.isPending ? "Making floor plans…" : stale ? "Update the floor plans" : round ? "Make floor plans again" : "Make floor plans"}
            </Button>
            {!mayMake && <p className="mt-2 text-xs text-muted-foreground">Your role can look at designs but not make new ones.</p>}
          </div>
        </form>

        <div ref={top} className="min-w-0 scroll-mt-20 space-y-4">
          {!round ? (
            <div className="relative overflow-hidden rounded-2xl border bg-[#fbfbf9] shadow-sm">
              <div className="h-[min(46rem,max(24rem,calc(100dvh-12rem)))] p-3">
                <SiteSketch plot={plot} setbacks={setbacks} unit={unit} floors={brief.floors} home={brief.built_up} />
              </div>
              {make.isPending ? (
                <Working words={!!words.trim()} />
              ) : (
                <div className="pointer-events-none absolute left-4 top-4 rounded-xl bg-[#14181c] px-4 py-3 text-white shadow-lg">
                  <p className="text-sm font-semibold">{DIR_WORD[brief.facing]}-facing site</p>
                  <p className="tabular text-xs text-white/75">{plotText(brief.plot_width, brief.plot_depth, unit)} · {areaText(brief.plot_width * brief.plot_depth, unit)}</p>
                  {ruled && <p className="tabular mt-1 text-xs font-semibold text-[#ffd666]">{areaText(groundFor(brief, ruled), unit)} left to build on</p>}
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <div className="mr-auto min-w-0">
                  <h2 className="text-lg font-semibold">
                    {round.result.choices.length === 0 ? "No plan fits yet" : `${round.result.choices.length} ${round.result.choices.length === 1 ? "plan" : "plans"} for your ${DIR_WORD[round.brief.facing].toLowerCase()}-facing site`}
                  </h2>
                  <p className="tabular text-xs text-muted-foreground">
                    {briefText(round.brief, unit)} · {round.result.tried.toLocaleString("en-IN")} layouts tried
                  </p>
                </div>
                {rounds.length > 1 && (
                  <div className="flex items-center gap-1">
                    <Button variant="outline" size="icon-sm" disabled={at === 0 || make.isPending} onClick={() => go(at - 1)} aria-label="Back to the plans before" title="Back to the plans before">
                      <ChevronLeft />
                    </Button>
                    <span className="tabular px-1 text-xs text-muted-foreground">{at + 1} of {rounds.length}</span>
                    <Button variant="outline" size="icon-sm" disabled={at === rounds.length - 1 || make.isPending} onClick={() => go(at + 1)} aria-label="Forward" title="Forward">
                      <ChevronRight />
                    </Button>
                  </div>
                )}
                {choice && (
                  <Button variant="outline" size="sm" disabled={make.isPending || !mayMake} onClick={() => make.mutate({ brief: round.brief, others: true })}>
                    <RefreshCw /> Show me others
                  </Button>
                )}
              </div>

              {round.brief.wishes.length > 0 && (
                <ul className="flex flex-wrap gap-1.5" aria-label="Your changes">
                  {round.brief.wishes.map((w) => (
                    <li key={w.room} className="inline-flex items-center gap-1 rounded-full bg-primary-soft py-1 pl-3 pr-1 text-xs font-medium text-primary-soft-foreground">
                      {wishText(w, round.brief.facing, (d) => DIR_WORD[d])}
                      <button
                        type="button"
                        disabled={make.isPending}
                        onClick={() => revise({ ...round.brief, wishes: round.brief.wishes.filter((x) => x.room !== w.room) })}
                        className="flex size-5 items-center justify-center rounded-full hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                        aria-label={`Take back: ${wishText(w, round.brief.facing, (d) => DIR_WORD[d])}`}
                      >
                        <X className="size-3" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {!!round.result.not_done?.length && (
                <Callout tone="warning" title="Not everything you asked for was possible">
                  <ul className="space-y-0.5">{round.result.not_done.map((t) => <li key={t}>{t}</li>)}</ul>
                  <p className="mt-1">Your plan from before is kept: use the arrows at the top to go back to it.</p>
                </Callout>
              )}
              {round.done && !round.result.not_done?.length && <Callout tone={round.done.includes(" stays at ") ? "info" : "success"} title={round.done} />}
              {round.understood.length > 0 && (
                <Callout tone="success" title={round.result.not_done?.length ? "What we understood" : "Done from your words"} icon={<Sparkles />}>
                  <ul className="space-y-0.5">{round.understood.map((t) => <li key={t}>{t}</li>)}</ul>
                </Callout>
              )}
              {round.notPossible.length > 0 && (
                <Callout tone="warning" title="This cannot be done here">
                  <ul className="space-y-0.5">{round.notPossible.map((t) => <li key={t}>{t}</li>)}</ul>
                </Callout>
              )}
              <AdviceList none={round.result.choices.length === 0} list={round.result.advice} busy={make.isPending} apply={(c) => make.mutate({ brief: { ...round.brief, ...c }, own: round.own, seed: round.seed })} />

              <div className="relative">
                <div className={cn("space-y-4 transition-opacity", make.isPending && "pointer-events-none opacity-40")} aria-busy={make.isPending}>
                  {round.result.choices.length > 0 && (
                    <div role="radiogroup" aria-label="Floor plan options" className="-mx-1 flex snap-x gap-3 overflow-x-auto px-1 py-1">
                      {round.result.choices.map((c, i) => (
                        <OptionCard key={c.id} choice={c} letter={LETTERS[i]} brief={round.brief} unit={unit} on={c === choice} onPick={() => setPicked(c.id)} />
                      ))}
                    </div>
                  )}
                  {choice && (
                    <>
                      <OptionDetail
                        key={`${at}:${choice.id}`}
                        choice={choice}
                        letter={letter}
                        brief={round.brief}
                        farLimit={limitsFor(round.brief, round.result.usual).far}
                        unit={unit}
                        busy={make.isPending || !mayMake}
                        onRoomChange={(r, c, name) => {
                          const next = withWish(round.brief, r, c);
                          if (JSON.stringify(next.wishes) === JSON.stringify(round.brief.wishes)) toast.info("That is already asked for as far as it goes");
                          else make.mutate({ brief: next, from: choice.saved, room: { was: choice, name, wish: r, sized: !!c.by } });
                        }}
                        onThree={setThree}
                        onUse={mayMake ? () => setUsing(choice) : undefined}
                      />
                      {status.data?.words && mayMake && <ChangeBox busy={make.isPending} letter={letter} onSend={(w) => revise(round.brief, w)} />}
                    </>
                  )}
                  {!choice && (
                    <div className="h-[min(38rem,70vh)] overflow-hidden rounded-2xl border bg-[#fbfbf9] p-3">
                      <SiteSketch plot={plot} setbacks={setbacks} unit={unit} floors={brief.floors} home={brief.built_up} />
                    </div>
                  )}
                </div>
                {make.isPending && <Working words={!!make.variables?.words?.trim()} />}
              </div>
            </>
          )}
        </div>
      </div>
      {using && round && <UseDialog choice={using} brief={round.brief} unit={unit} onClose={() => setUsing(null)} />}
    </div>
  );
}

function AdviceList({ list, none, busy, apply }: { list: Advice[]; none: boolean; busy: boolean; apply: (c: Partial<Brief>) => void }) {
  if (!list.length) return null;
  return (
    <Callout tone={none ? "warning" : "info"} title={none ? "Everything you asked for does not fit on this site" : "Good to know"}>
      <ul className="space-y-2">
        {list.map((a) => (
          <li key={a.text} className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span className="min-w-0 flex-1 basis-56">{a.text}</span>
            {a.change && (
              <Button size="xs" variant="outline" disabled={busy} onClick={() => apply(a.change!)}>
                Do this
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Callout>
  );
}

const STEPS = ["Placing the house inside the setbacks", "Trying room layouts", "Putting in doors, windows and stairs", "Measuring every room again", "Choosing the best and most different ones"];

function Working({ words }: { words: boolean }) {
  const steps = words ? ["Reading your words", ...STEPS] : STEPS;
  const [n, setN] = React.useState(0);
  React.useEffect(() => {
    const t = setInterval(() => setN((k) => Math.min(k + 1, steps.length - 1)), words && n === 0 ? 5000 : 1500);
    return () => clearInterval(t);
  }, [steps.length, words, n]);
  return (
    <div className="absolute inset-x-0 top-24 z-10 flex justify-center px-4" role="status">
      <div className="w-full max-w-sm rounded-2xl bg-[#14181c] p-5 text-white shadow-2xl">
        <svg viewBox="0 0 120 60" className="mx-auto mb-4 h-20" fill="none" stroke="var(--brand)" strokeWidth="2.5" strokeLinecap="square" aria-hidden>
          {["M10 5H110V55H10Z", "M50 5V32", "M10 32H74", "M74 22V55", "M74 32H110"].map((d, i) => (
            <path key={d} d={d} pathLength={1} strokeDasharray="1" className="planner-draw" style={{ animationDelay: `${i * 0.35}s` }} />
          ))}
        </svg>
        <p className="text-center text-sm font-semibold">{steps[n]}…</p>
        <p className="mt-1 text-center text-xs text-white/65">Usually a few seconds, up to half a minute for difficult sites.</p>
      </div>
    </div>
  );
}

const IDEAS = ["Bigger kitchen", "Living room at the back", "Add a study", "One more bathroom", "Dining next to the kitchen in its own room"];

function ChangeBox({ busy, letter, onSend }: { busy: boolean; letter: string; onSend: (w: string) => void }) {
  const [text, setText] = React.useState("");
  const send = () => {
    if (!text.trim() || busy) return;
    onSend(text);
  };
  return (
    <section className="rounded-2xl border bg-card p-4 shadow-sm" aria-label="Change in your own words">
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Sparkles className="size-4" /> Change option {letter} in your own words
      </h3>
      <div className="mt-3 flex items-end gap-2">
        <textarea
          value={text}
          rows={2}
          maxLength={1500}
          aria-label="What should change?"
          onChange={(e) => setText(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          placeholder="For example: make the master bedroom bigger and move the kitchen to the back"
          className="min-h-11 flex-1 resize-none rounded-lg border border-input bg-card px-3 py-2 text-sm placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/20"
        />
        <Button size="icon" className="size-11" onClick={send} disabled={busy || !text.trim()} aria-label="Change it">
          <ArrowUp />
        </Button>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {IDEAS.map((t) => (
          <button key={t} type="button" onClick={() => setText(t)} className="rounded-full border px-3 py-1 text-xs text-muted-foreground transition hover:border-foreground/30 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {t}
          </button>
        ))}
      </div>
    </section>
  );
}

/** Makes a project from the option and opens it in the studio. */
function UseDialog({ choice, brief, unit, onClose }: { choice: Choice; brief: Brief; unit: Unit; onClose: () => void }) {
  const router = useRouter();
  const qc = useQueryClient();
  const projects = useProjects();
  const [typed, setName] = React.useState<string | null>(null);
  const name = typed ?? freeName(`${plotText(brief.plot_width, brief.plot_depth, unit)} ${DIR_WORD[brief.facing].toLowerCase()}-facing home`, projects.data);
  const { lead, link } = useEnquiry(useSearchParams().get("lead"));
  const [ownClient, setClient] = React.useState<string | null>(null);
  const client = ownClient ?? lead?.name ?? "";
  const create = useMutation({
    mutationFn: async () => {
      const defaults = await qc.fetchQuery({ queryKey: qk.defaults("independent_house"), queryFn: () => api.reference.defaults("independent_house"), staleTime: Infinity });
      const project = await api.projects.create({ name: name.trim(), client_name: client.trim() || undefined, intake: intakeFor(defaults, brief, choice) });
      try {
        for (const p of choice.plans) await api.plans.create(project.id, p);
      } catch (e) {
        // half a house is no use
        await api.projects.remove(project.id).catch(() => undefined);
        throw e;
      }
      return project;
    },
    onSuccess: (p) => {
      qc.setQueryData(qk.projects.detail(p.id), p);
      qc.invalidateQueries({ queryKey: qk.projects.list() });
      void link(p.id);
      router.push(`/design/${p.id}`);
    },
    onError: (e) => toast.error("Couldn't open the plan in the studio", { description: errorMessage(e) }),
  });
  return (
    <Dialog open onOpenChange={(o) => !o && !create.isPending && onClose()}>
      <DialogContent>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim().length >= 2) create.mutate();
          }}
        >
          <DialogHeader>
            <DialogTitle>Open this plan in the design studio</DialogTitle>
            <DialogDescription>Every wall, door and room can be changed there. Then the 3D walk, interiors, structure and bill of quantities follow from it.</DialogDescription>
          </DialogHeader>
          <div className="my-5 space-y-4">
            <Field label="Name of the design" htmlFor="plan-name">
              <Input id="plan-name" value={name} maxLength={120} autoFocus onChange={(e) => setName(e.currentTarget.value)} />
            </Field>
            <Field label="Client" htmlFor="plan-client" optional>
              <Input id="plan-client" value={client} maxLength={120} onChange={(e) => setClient(e.currentTarget.value)} />
            </Field>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={create.isPending}>
              Cancel
            </Button>
            <Button type="submit" loading={create.isPending} disabled={name.trim().length < 2}>
              Open in the studio
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
