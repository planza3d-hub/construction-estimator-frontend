"use client";
import * as React from "react";
import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { marketing } from "./api";
import type { LeadChange, TemplateList } from "./types";
import { MOMENTS } from "./words";

export const mk = {
  all: ["marketing"] as const,
  overview: (d: number) => ["marketing", "overview", d] as const,
  campaigns: (d: number) => ["marketing", "campaigns", d] as const,
  leads: ["marketing", "leads"] as const,
  lead: (id: string) => ["marketing", "lead", id] as const,
  calls: ["marketing", "calls"] as const,
  call: (id: string) => ["marketing", "call", id] as const,
  chats: ["marketing", "chats"] as const,
  broadcasts: ["marketing", "broadcasts"] as const,
  templates: ["marketing", "templates"] as const,
  settings: ["marketing", "settings"] as const,
  connections: ["marketing", "connections"] as const,
  assistant: ["marketing", "assistant"] as const,
};

// Leads, calls and messages change by themselves, so open pages look again.
const LIVE = 15_000;
export const useOverview = (days: number, enabled = true) => useQuery({ queryKey: mk.overview(days), queryFn: () => marketing.overview(days), refetchInterval: 60_000, enabled });
export const useCampaigns = (days: number) => useQuery({ queryKey: mk.campaigns(days), queryFn: () => marketing.campaigns(days) });
export const useLeads = () => useQuery({ queryKey: mk.leads, queryFn: marketing.leads, refetchInterval: LIVE });
export const useLead = (id: string | null) =>
  useQuery({ queryKey: mk.lead(id ?? ""), queryFn: () => marketing.lead(id!), enabled: !!id, refetchInterval: (s) => (s.state.data?.calls.some((c) => c.status === "queued" || c.status === "dialing") ? 2_500 : 6_000) });
/** The enquiry a new project is started for, and the link from it to the project. */
export function useEnquiry(id: string | null) {
  const q = useQueryClient();
  const lead = useQuery({ queryKey: mk.lead(id ?? ""), queryFn: () => marketing.lead(id!), enabled: !!id }).data;
  const link = async (project_id: string) => {
    if (!id) return;
    // the project is there already: a missing link must not look like a failure
    await marketing.changeLead(id, { project_id }).catch(() => undefined);
    await q.invalidateQueries({ queryKey: mk.all });
  };
  return { lead, link };
}
export const useCalls = () => useQuery({ queryKey: mk.calls, queryFn: marketing.calls, refetchInterval: LIVE });
export const useChats = () => useQuery({ queryKey: mk.chats, queryFn: marketing.chats, refetchInterval: 8_000 });
export const useBroadcasts = () => useQuery({ queryKey: mk.broadcasts, queryFn: marketing.broadcasts, refetchInterval: LIVE });
// in the order in which a customer meets them, not by the alphabet
const ORDER = Object.keys(MOMENTS);
const byJourney = (d: TemplateList): TemplateList => ({ ...d, templates: [...d.templates].sort((a, b) => ORDER.indexOf(a.moment) - ORDER.indexOf(b.moment)) });
export const useTemplates = () => useQuery({ queryKey: mk.templates, queryFn: marketing.templates, select: byJourney });
export const useMarketingSettings = () => useQuery({ queryKey: mk.settings, queryFn: marketing.settings });
export const useConnections = () => useQuery({ queryKey: mk.connections, queryFn: marketing.connections });

export const refresh = (q: QueryClient) => q.invalidateQueries({ queryKey: mk.all });

/** A change that shows its own success and failure and reloads the pages. */
export function useAct<A, R>(fn: (a: A) => Promise<R>, opts: { done?: string | ((r: R, a: A) => string | null); then?: (r: R, a: A) => void } = {}) {
  const q = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r, a) => {
      const text = typeof opts.done === "function" ? opts.done(r, a) : opts.done;
      if (text) toast.success(text);
      opts.then?.(r, a);
      return refresh(q);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
}

export const useChangeLead = (done?: string) => useAct((a: { id: string; change: LeadChange }) => marketing.changeLead(a.id, a.change), { done });

/** The present, renewed every half minute, for "overdue" and the like. */
export function useNow(): number {
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(t);
  }, []);
  return now;
}
