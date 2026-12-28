"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { docs } from "./api";
import { source } from "./project";

const key = (...k: (string | boolean | null)[]) => ["docs", ...k];
export const docKey = (id: string) => key("doc", id);

export const useDocs = (q: { project?: string; bin?: boolean } = {}, enabled = true) => useQuery({ queryKey: key("list", q.project ?? null, !!q.bin), queryFn: () => docs.list(q), enabled });
/** Fresh each time a paper is opened; while it is open the editor holds the truth. */
export const useDoc = (id: string) => useQuery({ queryKey: docKey(id), queryFn: () => docs.read(id), staleTime: 0, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false, retry: 1 });
export const useCompany = () => useQuery({ queryKey: key("company"), queryFn: docs.company, staleTime: 60_000 });
export const useOwnTemplates = () => useQuery({ queryKey: key("templates"), queryFn: docs.templates });
export const useOwnClauses = () => useQuery({ queryKey: key("clauses"), queryFn: docs.clauses });
export const useVersions = (id: string) => useQuery({ queryKey: key("versions", id), queryFn: () => docs.versions(id), staleTime: 0 });
export const useAi = () => useQuery({ queryKey: key("ai"), queryFn: docs.ai, staleTime: 60_000 }).data?.ready;
export const useSource = (project: string | null) => useQuery({ queryKey: key("source", project), queryFn: () => source(project), staleTime: 60_000 });

export function useDocsDo<A, R>(fn: (a: A) => Promise<R>, opts: { done?: string; then?: (r: R, a: A) => void } = {}) {
  const q = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r, a) => {
      if (opts.done) toast.success(opts.done);
      opts.then?.(r, a);
      // the open paper is left alone: the editor holds it
      return q.invalidateQueries({ queryKey: ["docs"], predicate: (x) => x.queryKey[1] !== "doc" });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
}
