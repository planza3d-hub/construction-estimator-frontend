"use client";
import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ApiError, errorMessage } from "@/lib/api";
import { permit } from "@/lib/permit/api";
import { along, insideHouse } from "@/lib/permit/place";
import type { Facts, PermitPage, Setup } from "@/lib/permit/types";

const key = (id: string) => ["permit", id] as const;

/** The server refuses the value itself, not the request. */
const wrongValue = (e: unknown) => e instanceof ApiError && [400, 422].includes(e.status);

export function usePermit(id: string) {
  // plans change on other pages: ask again on every visit
  return useQuery({ queryKey: key(id), queryFn: () => permit.read(id), enabled: !!id, staleTime: 0, refetchOnWindowFocus: true });
}

export function usePermitStatus(id: string, enabled = true) {
  return useQuery({ queryKey: [...key(id), "status"], queryFn: () => permit.status(id), enabled: !!id && enabled, staleTime: 10_000 });
}

export function useKeptSet(id: string, n: number | null) {
  return useQuery({ queryKey: [...key(id), "set", n], queryFn: () => permit.set(id, n!), enabled: n !== null, staleTime: Infinity });
}

/** A change that answers with the whole page. */
export function usePermitChange<A>(id: string, run: (a: A) => Promise<PermitPage>, o: { done?: string; then?: (p: PermitPage) => void } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (p) => {
      qc.setQueryData(key(id), p);
      void qc.invalidateQueries({ queryKey: [...key(id), "status"] });
      if (o.done) toast.success(o.done);
      o.then?.(p);
    },
    onError: (e) => toast.error("That didn’t work", { description: errorMessage(e) }),
  });
}

/**
 * What the user changes. It shows at once, is measured by the server while
 * they go on (one request at a time, the newest next), and is saved by itself
 * a moment after the last change.
 */
export function usePermitDraft(id: string, saved: Setup) {
  const qc = useQueryClient();
  const [draft, setDraft] = React.useState<Setup | null>(null);
  const [live, setLive] = React.useState<Facts | null>(null);
  const [problem, setProblem] = React.useState<{ text: string; lost: boolean } | null>(null);
  const r = React.useRef({ next: null as Setup | null, asking: false, saving: false, ask: 0, save: 0, gone: false, round: 0, waiting: { by: {} as Partial<Setup>, quarters: 0 } });
  const kept = React.useRef(saved);
  React.useEffect(() => {
    kept.current = saved;
  }, [saved]);

  const flush = React.useCallback(async () => {
    const q = r.current;
    window.clearTimeout(q.save);
    if (q.saving) return;
    q.saving = true;
    while (q.next) {
      const s: Setup = q.next;
      try {
        const p = await permit.save(id, s);
        qc.setQueryData(key(id), p);
        void qc.invalidateQueries({ queryKey: [...key(id), "status"] });
        if (q.next === s) {
          q.next = null;
          if (!q.gone) {
            setDraft(null);
            setLive(null);
            setProblem(null);
          }
        }
      } catch (e) {
        // a value that cannot be: wait for the next change. Anything else: say that it is not saved.
        if (!q.gone) setProblem({ text: errorMessage(e), lost: !wrongValue(e) });
        if (q.next === s) break;
      }
    }
    q.saving = false;
  }, [id, qc]);

  const measure = React.useCallback(async () => {
    const q = r.current;
    q.ask = 0;
    if (q.asking) return;
    q.asking = true;
    let done: Setup | null = null;
    while (q.next && q.next !== done) {
      const s: Setup = q.next;
      try {
        const f = await permit.attempt(id, s);
        if (!q.gone && q.next) {
          setLive(f);
          setProblem((p) => (p?.lost ? p : null));
        }
      } catch (e) {
        if (!q.gone && q.next === s && wrongValue(e)) setProblem({ text: errorMessage(e), lost: false });
      }
      done = s;
    }
    q.asking = false;
  }, [id]);

  const change = React.useCallback(
    (by: Partial<Setup> | ((s: Setup) => Partial<Setup>)) => {
      const q = r.current;
      const now = q.next ?? kept.current;
      const s = { ...now, ...(typeof by === "function" ? by(now) : by) };
      q.next = s;
      setDraft(s);
      // not started again by the next change: a drag must not wait for its end
      q.ask ||= window.setTimeout(measure, 60);
      window.clearTimeout(q.save);
      q.save = window.setTimeout(flush, 900);
    },
    [measure, flush],
  );

  /**
   * The app finds a new place for the house: what stands inside it, like the
   * car in the garage, goes along. `quarters`: how often the house turns.
   */
  const settle = React.useCallback(
    async (by: Partial<Setup>, quarters = 0) => {
      const q = r.current;
      const from = q.next ?? kept.current;
      const mine = ++q.round;
      q.waiting = { by: { ...q.waiting.by, ...by }, quarters: q.waiting.quarters + quarters };
      const { by: all, quarters: n } = q.waiting;
      let marks: Partial<Setup> = {};
      if (from.marks.length) {
        try {
          const [a, b] = await Promise.all([permit.attempt(id, from), permit.attempt(id, { ...from, ...all })]);
          marks = { marks: from.marks.map((m) => (insideHouse(a, m) ? along(m, a, b, n) : m)) };
        } catch {
          // a wrong value: it is said when the change itself is measured
        }
      }
      if (mine !== q.round) return;
      q.waiting = { by: {}, quarters: 0 };
      change({ ...all, ...marks });
    },
    [id, change],
  );

  React.useEffect(() => {
    const q = r.current;
    q.gone = false;
    const leave = (e: BeforeUnloadEvent) => {
      if (q.next) {
        void flush();
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", leave);
    return () => {
      window.removeEventListener("beforeunload", leave);
      q.gone = true;
      window.clearTimeout(q.ask);
      q.ask = 0;
      void flush();
    };
  }, [flush]);

  return { setup: draft ?? saved, dirty: !!draft, live, problem, change, settle, flush };
}
export type PermitDraft = ReturnType<typeof usePermitDraft>;
export type ChangeSetup = PermitDraft["change"];
export type SettleHouse = PermitDraft["settle"];
