"use client";
// Trends: photos of real homes from design magazines, sorted by what they
// show, and ready to be used in a property.
import * as React from "react";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import { useSearchParams } from "next/navigation";
import { PageContainer } from "@/components/layout/page";
import { Change, Section } from "@/components/trends/bits";
import { Detail, type Opened } from "@/components/trends/detail";
import { Gallery, Saved } from "@/components/trends/gallery";
import { Hero } from "@/components/trends/hero";
import { Lab } from "@/components/trends/lab";
import { LookDetail } from "@/components/trends/look-detail";
import { Match } from "@/components/trends/match";
import { Materials } from "@/components/trends/materials";
import { News, Ticker } from "@/components/trends/news";
import { Pairs } from "@/components/trends/pairs";
import { Present, type Slide } from "@/components/trends/present";
import { isWhere, SectionBar, SectionIndex, type Where } from "@/components/trends/sections";
import { KindPage } from "@/components/trends/studio";
import { Wall, type Filter, type LookActs } from "@/components/trends/wall";
import { World } from "@/components/trends/world";
import { useLookRooms, useLooks, usePulse, useSaved } from "@/hooks/trends";
import { canEdit, useAuth } from "@/lib/auth";
import { kindOf, TRENDS } from "@/lib/trends/designs";
import { ranked } from "@/lib/trends/heat";
import { photoIds, roomInfo, type Look } from "@/lib/trends/looks";
import type { Days } from "@/lib/trends/types";

const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const NO_FILTER: Filter = {};

export default function TrendsPage() {
  const params = useSearchParams();
  const [days, setDays] = React.useState<Days>(30);
  const q = usePulse(days);
  const pulse = q.data;
  const rooms = useLookRooms(days).data;
  const may = canEdit(useAuth().user);
  const list = React.useMemo(() => ranked(TRENDS, pulse), [pulse]);
  const { saved, toggle } = useSaved();
  const [topic, setTopic] = React.useState<{ id: string; name: string } | null>(null);
  const [filter, setFilter] = React.useState<Filter>(NO_FILTER);
  const [showing, setShowing] = React.useState(false);
  const [photo, setPhoto] = React.useState<Look | null>(null);

  // section, open design and open photo are in the address, so they can be sent to someone and Back works
  const asked = params.get("in");
  const where: Where = isWhere(asked) ? asked : "all";
  const room = roomInfo(where);
  const kind = kindOf(where);
  const [sub, own] = [params.get("sub"), params.get("own")];
  const address = (p: Record<string, string | null | undefined>, replace = false) => {
    const q = new URLSearchParams(Object.entries(p).flatMap(([k, v]) => (v ? [[k, v]] : []))).toString();
    window.history[replace ? "replaceState" : "pushState"]({ trend: true }, "", q ? `?${q}` : window.location.pathname);
  };
  const here = { in: where === "all" ? null : where, sub, own };
  const go = (w: Where, sub?: string) => {
    setTopic(null);
    setFilter(NO_FILTER);
    address({ in: w === "all" ? null : w, sub });
    window.scrollTo({ top: 0, behavior: "auto" });
  };
  const look = params.get("look");
  const opened: Opened | null = look ? { id: look, combo: params.get("colours") ?? undefined, use: params.get("use") === "1", at: params.get("project") ? { project: params.get("project")!, room: params.get("room") ?? "" } : undefined } : null;
  const open = (id: string, combo?: string, at?: Opened["at"]) => address({ ...here, look: id, colours: combo, project: at?.project, room: at?.room });
  const use = (id: string) => address({ ...here, look: id, use: "1" });
  const close = () => address(here, true);
  const openPhoto = (l: Look, use?: boolean) => {
    setPhoto(l);
    address({ ...here, photo: l.id, use: use ? "1" : null });
  };
  const toWall = (f: Filter, t?: { id: string; name: string }) => {
    setFilter(f);
    setTopic(t ?? null);
    address({});
    // after the view that was open has closed
    setTimeout(() => document.getElementById("photos")?.scrollIntoView({ behavior: calm() ? "auto" : "smooth" }), 90);
  };
  const pick = (t: { id: string; name: string }) => {
    if (roomInfo(t.id)) return go(roomInfo(t.id)!.id);
    toWall({ topic: t.id }, t);
  };

  // the cards are kept while the address changes, so they get the same functions every time
  const latest = React.useRef({ openPhoto, toggle });
  React.useEffect(() => {
    latest.current = { openPhoto, toggle };
  });
  const acts = React.useMemo<LookActs>(() => ({ openLook: (l) => latest.current.openPhoto(l), useLook: may ? (l) => latest.current.openPhoto(l, true) : undefined, saved, toggle: (id) => latest.current.toggle(id) }), [may, saved]);

  const ids = React.useMemo(() => photoIds(saved), [saved]);
  const kept = useLooks({ ids: ids.join(",") }, ids.length > 0 && (where === "saved" || showing || where === "all"));
  const photos = React.useMemo(() => (ids.length ? (kept.data?.pages ?? []).flatMap((p) => p.looks).filter((l) => ids.includes(l.id)) : []), [kept.data, ids]);
  const slides: Slide[] = React.useMemo(() => {
    const mine = list.filter((w) => saved.includes(w.design.id)).map((w) => w.design);
    if (photos.length + mine.length > 1) return [...photos, ...mine];
    return (rooms?.rooms ?? []).flatMap((r) => r.covers.slice(0, 1));
  }, [list, saved, photos, rooms]);

  return (
    <MotionConfig reducedMotion="user">
      <PageContainer className="space-y-6">
        <SectionBar where={where} go={go} saved={saved.length} />
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={where} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.25, ease: "easeOut" }} className="space-y-14 sm:space-y-20">
            {where === "all" ? (
              <>
                <div className="space-y-3">
                  <Hero rooms={rooms} days={days} setDays={setDays} open={acts.openLook} use={acts.useLook} present={slides.length > 1 ? () => setShowing(true) : undefined} search={(q) => toWall({ q })} />
                  <Ticker pulse={pulse} pick={pick} />
                </div>
                <SectionIndex rooms={rooms} pulse={pulse} go={go} />
                <Section id="photos" title={topic ? `Homes with ${topic.name.toLowerCase()}` : days === 7 ? "Best of this week" : "Best of this month"} text="Real homes of every kind. Open one to see its colours, its source and more like it.">
                  <Wall filter={filter} setFilter={(f) => (setFilter(f), setTopic(null))} days={days} acts={acts} />
                </Section>
                <World list={list} pulse={pulse} open={open} days={days} openLook={acts.openLook} all={(c) => toWall({ country: c.id })} />
                <Materials pulse={pulse} pick={pick} />
                <Gallery list={list} days={days} topic={topic} clearTopic={() => setTopic(null)} open={open} saved={saved} toggle={toggle} />
                <Match list={list} open={open} />
                <News pulse={pulse} failed={q.isError} pending={q.isPending} pick={pick} />
              </>
            ) : where === "colours" ? (
              <>
                <Pairs colour={filter.colour} pick={(colour) => { setFilter({ colour }); setTimeout(() => document.getElementById("photos")?.scrollIntoView({ behavior: calm() ? "auto" : "smooth" }), 60); }} openLook={acts.openLook} />
                <Section id="photos" title="Rooms by colour" text="Choose a colour, or pick any with the pipette.">
                  <Wall filter={filter} setFilter={setFilter} days={days} acts={acts} />
                </Section>
                <Lab pulse={pulse} open={open} />
              </>
            ) : where === "saved" ? (
              <Saved list={list} open={open} saved={saved} toggle={toggle} present={() => setShowing(true)} photos={photos} acts={acts} />
            ) : (
              room && (
                <section aria-labelledby="room-title" className="space-y-6">
                  <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
                    <div>
                      <h1 id="room-title" className="font-display text-4xl font-semibold tracking-tight [font-stretch:112%] sm:text-6xl">{room.name}</h1>
                      <p className="mt-2 max-w-xl text-muted-foreground sm:text-lg">{room.text}</p>
                    </div>
                    {(() => {
                      const heat = pulse?.topics.find((t) => t.id === room.id);
                      return heat && heat.articles > 0 && <p className="text-sm text-muted-foreground"><span className="font-display text-2xl font-semibold tabular-nums text-foreground">{heat.articles}</span> articles about it in {pulse!.days} days <Change value={heat.change} /></p>;
                    })()}
                  </div>
                  <Wall
                    room={room}
                    sub={sub}
                    setSub={(v) => address({ in: where, sub: v }, true)}
                    filter={filter}
                    setFilter={setFilter}
                    days={days}
                    acts={acts}
                    endless
                    between={kind && !sub && !Object.values(filter).some(Boolean) && <KindPage kind={kind} list={list} group={own} setGroup={(v) => address({ in: where, sub, own: v }, true)} open={open} use={use} saved={saved} toggle={toggle} />}
                  />
                </section>
              )
            )}
          </motion.div>
        </AnimatePresence>
      </PageContainer>
      <Detail opened={opened} list={list} saved={saved} toggle={toggle} close={close} pick={pick} />
      <LookDetail id={params.get("photo")} known={photo} close={close} acts={acts} topics={pulse?.topics ?? []} use={params.get("use") === "1"} section={room?.id ?? null} pickKind={(r, k) => isWhere(r) && go(r, k)} pickTopic={pick} />
      {showing && slides.length > 0 && <Present open list={slides} onClose={() => setShowing(false)} saved={saved} toggle={toggle} />}
    </MotionConfig>
  );
}
