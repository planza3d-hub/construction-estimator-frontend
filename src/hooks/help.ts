"use client";
import * as React from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { help } from "@/lib/help/api";
import type { Where } from "@/lib/help/types";

const all = ["help"] as const;
const key = (w: Where) => [...all, "talk", "key" in w ? w.key : w.id, "team" in w && !!w.team] as const;

/** New answers and requests, asked for all the time while the app is open. */
export function useBadge() {
  return useQuery({ queryKey: [...all, "badge"], queryFn: help.badge, refetchInterval: 20_000, refetchOnWindowFocus: true, retry: false, staleTime: 5_000 });
}

export function useMine() {
  return useQuery({ queryKey: [...all, "mine"], queryFn: help.mine, refetchInterval: 20_000 });
}

export function useTalk(w: Where) {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: key(w), queryFn: () => help.read(w), refetchInterval: 8_000, refetchOnWindowFocus: true });
  // opening it is reading it
  const n = q.data?.messages.length;
  React.useEffect(() => {
    if (n) for (const k of ["badge", "mine", "desk"]) void qc.invalidateQueries({ queryKey: [...all, k] });
  }, [n, qc]);
  return q;
}

export function useDesk(f: { state: string; kind: string; q: string }) {
  return useQuery({ queryKey: [...all, "desk", f], queryFn: () => help.desk(f), refetchInterval: 12_000, refetchOnWindowFocus: true, placeholderData: keepPreviousData });
}

export function useAlerts() {
  return useQuery({ queryKey: [...all, "settings"], queryFn: help.settings, refetchInterval: (q) => (q.state.data?.log.some((l) => l.state === "waiting" || l.state === "sending") ? 2_500 : 30_000) });
}

/** Any change to the help center: everything shown of it is asked for again. */
export function useChange<A, R>(run: (a: A) => Promise<R>, o: { done?: string; then?: (r: R, a: A) => void } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (r, a) => {
      if (o.done) toast.success(o.done);
      o.then?.(r, a);
      return qc.invalidateQueries({ queryKey: all });
    },
    onError: (e) => toast.error("That didn’t work", { description: errorMessage(e) }),
  });
}

/** A file of a request as an address for `<img>`, which cannot send the token. */
export function useFile(w: Where, id: string, wanted = true) {
  const { data } = useQuery({ queryKey: ["help-file", id], queryFn: () => help.file(w, id), enabled: wanted, staleTime: Infinity, gcTime: 5 * 60_000 });
  const [url, setUrl] = React.useState<string>();
  React.useEffect(() => {
    if (!data) return;
    const u = URL.createObjectURL(data);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address must be given back when the picture goes
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [data]);
  return { url, blob: data };
}
