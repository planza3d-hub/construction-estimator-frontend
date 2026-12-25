"use client";
import * as React from "react";
import type { IntakeOptions, Issue, SiteContext } from "@/lib/types";

export interface WizardContextValue {
  /** Server issues keyed by dotted intake path. */
  issueMap: Record<string, Issue[]>;
  options: IntakeOptions | undefined;
  /** Location-derived context from /locations/resolve (null until state+city chosen). */
  site: SiteContext | null;
  siteExact: boolean | null;
  siteLoading: boolean;
  goToStep: (index: number) => void;
  readOnly: boolean;
}

export const WizardContext = React.createContext<WizardContextValue | null>(null);

export function useWizard(): WizardContextValue {
  const ctx = React.useContext(WizardContext);
  if (!ctx) throw new Error("useWizard must be used inside the intake wizard");
  return ctx;
}

/** First server error (else warning) message reported for a dotted path. */
export function useServerIssue(path: string): { error: string | null; warning: string | null } {
  const { issueMap } = useWizard();
  const list = issueMap[path] ?? [];
  const err = list.find((i) => i.severity === "error");
  const warn = list.find((i) => i.severity === "warning");
  return { error: err?.message ?? null, warning: warn?.message ?? null };
}
