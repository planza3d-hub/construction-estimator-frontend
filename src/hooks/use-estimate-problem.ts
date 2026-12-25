"use client";
import * as React from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ApiError, errorMessage } from "@/lib/api";
import { stepForField } from "@/lib/intake";

/** Says what keeps an estimate from being calculated, with a button to the place where it is fixed. */
export function useEstimateProblem(projectId: string) {
  const router = useRouter();
  return React.useCallback(
    (e: unknown, id?: string | number) => {
      const errors = e instanceof ApiError ? e.issues.filter((i) => i.severity === "error") : [];
      const first = errors[0];
      if (!first) {
        toast.error("Couldn't generate estimate", { id, description: errorMessage(e) });
        return;
      }
      const step = stepForField(first.field);
      const plans = step < 0 && first.code.startsWith("plans.");
      toast.error(errors.length > 1 ? `${errors.length} things are missing for the estimate` : "One thing is missing for the estimate", {
        id,
        description: errors.slice(0, 3).map((i) => i.message).join(" "),
        duration: 12_000,
        action: {
          label: "Fix now",
          onClick: () => router.push(`/projects/${projectId}/${plans ? "plans" : `requirements${step >= 0 ? `?step=${step + 1}` : ""}`}`),
        },
      });
    },
    [projectId, router],
  );
}
