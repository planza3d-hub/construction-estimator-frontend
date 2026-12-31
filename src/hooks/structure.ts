"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { structure } from "@/lib/structure/api";
import type { Page } from "@/lib/structure/types";

const key = (id: string) => ["structure", id] as const;

export function useStructure(id: string) {
  // plans and requirements change on other pages: ask again on every visit
  return useQuery({ queryKey: key(id), queryFn: () => structure.read(id), enabled: !!id, staleTime: 0, refetchOnWindowFocus: true });
}

export function useRevision(id: string, n: number | null) {
  return useQuery({ queryKey: [...key(id), n], queryFn: () => structure.revision(id, n!), enabled: n !== null, staleTime: 60_000 });
}

/** A change that answers with the whole page. */
export function useStructureChange<A>(id: string, run: (a: A) => Promise<Page>, o: { done?: string; then?: (p: Page) => void; quiet?: boolean } = {}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: run,
    onSuccess: (p) => {
      qc.setQueryData(key(id), p);
      if (o.done) toast.success(o.done);
      o.then?.(p);
    },
    onError: (e) => {
      if (!o.quiet) toast.error("That didn’t work", { description: errorMessage(e) });
    },
  });
}
