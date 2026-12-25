"use client";
import * as React from "react";
import { toast } from "sonner";
import { api, errorMessage } from "@/lib/api";
import { downloadBlob } from "@/lib/utils";

/** Download the Excel BOQ for an estimate (auth header → blob). */
export function useExportEstimate() {
  const [pending, setPending] = React.useState(false);
  const run = React.useCallback(async (estimateId: string, filename: string) => {
    setPending(true);
    try {
      const blob = await api.estimates.exportXlsx(estimateId);
      downloadBlob(blob, filename.endsWith(".xlsx") ? filename : `${filename}.xlsx`);
      toast.success("Excel BOQ downloaded");
    } catch (e) {
      toast.error("Export failed", { description: errorMessage(e) });
    } finally {
      setPending(false);
    }
  }, []);
  return { exportXlsx: run, exporting: pending };
}

export function safeFilename(s: string): string {
  return s.replace(/[^\w\- ]+/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "estimate";
}
