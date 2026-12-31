"use client";
// Designs the building again while the engineer changes it. One request runs
// at a time; when it is back, the newest settings go next, so a drag shows
// steady progress and never an old answer over a new one.
import * as React from "react";
import { errorMessage } from "@/lib/api";
import { structure } from "@/lib/structure/api";
import { sameSettings } from "@/lib/structure/edit";
import type { Design, Settings } from "@/lib/structure/types";

export interface Live {
  /** The latest design that came back, and the settings it was made with. */
  made: { settings: Settings; design: Design } | null;
  /** A newer change is still being worked on. */
  busy: boolean;
  error: string | null;
}
const NONE: Live = { made: null, busy: false, error: null };

export function useLive(id: string, draft: Settings | null): Live {
  const [state, setState] = React.useState<Live>(NONE);
  const next = React.useRef<Settings | null>(null);
  const running = React.useRef<AbortController | null>(null);
  const timer = React.useRef<number | null>(null);
  const [had, setHad] = React.useState(!!draft);
  if (had !== !!draft) {
    // nothing of an earlier round shows up in the next one
    setHad(!!draft);
    if (!draft) setState(NONE);
  }

  React.useEffect(() => {
    next.current = draft;
    if (!draft) {
      running.current?.abort();
      running.current = null;
      return;
    }
    const go = async () => {
      const settings = next.current;
      if (!settings || running.current) return;
      const c = (running.current = new AbortController());
      setState((s) => ({ ...s, busy: true }));
      let out: Partial<Live>;
      try {
        out = { made: { settings, design: await structure.attempt(id, settings, c.signal) }, error: null };
      } catch (e) {
        if (c.signal.aborted) return;
        out = { error: errorMessage(e) };
      }
      if (running.current !== c) return;
      running.current = null;
      const more = next.current !== settings;
      setState((s) => ({ ...s, ...out, busy: more }));
      if (more) void go();
    };
    // the timer is not started again by the next change: a drag must not wait for its end
    timer.current ??= window.setTimeout(() => {
      timer.current = null;
      void go();
    }, 70);
  }, [id, draft]);
  React.useEffect(
    () => () => {
      running.current?.abort();
      if (timer.current !== null) window.clearTimeout(timer.current);
      running.current = timer.current = null;
    },
    [],
  );
  return state;
}

/** Settings being changed, with a way back. */
export function useDraft(saved: Settings, id: string) {
  const [past, setPast] = React.useState<{ list: Settings[]; at: number }>({ list: [], at: -1 });
  const last = React.useRef<{ tag: string; time: number }>({ tag: "", time: 0 });
  const draft = past.at >= 0 ? past.list[past.at] : null;
  /** Changes with the same tag close after each other are one step back. */
  const change = React.useCallback((s: Settings, tag = "") => {
    const now = Date.now();
    const join = !!tag && last.current.tag === tag && now - last.current.time < 900;
    last.current = { tag, time: now };
    setPast((p) => {
      const keep = p.at < 0 ? [saved] : p.list.slice(0, p.at + (join && p.at > 0 ? 0 : 1));
      // the first is always what is saved
      const list = [keep[0], ...[...keep.slice(1), s].slice(-60)];
      return { list, at: list.length - 1 };
    });
  }, [saved]);
  const clear = React.useCallback(() => setPast({ list: [], at: -1 }), []);
  const step = React.useCallback((by: -1 | 1) => {
    last.current = { tag: "", time: 0 };
    setPast((p) => ({ ...p, at: Math.max(p.list.length ? 0 : -1, Math.min(p.list.length - 1, p.at + by)) }));
  }, []);
  const active = React.useMemo(() => (past.at > 0 && draft && !sameSettings(draft, saved) ? draft : null), [past.at, draft, saved]);
  const live = useLive(id, active);
  return { draft: active, live, change, clear, undo: past.at > 0 ? () => step(-1) : null, redo: past.list.length > past.at + 1 ? () => step(1) : null };
}
export type Draft = ReturnType<typeof useDraft>;
