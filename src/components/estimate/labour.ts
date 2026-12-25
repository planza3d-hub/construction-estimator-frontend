import { toNumber } from "@/lib/format";
import type { EstimateTotals, Money } from "@/lib/types";

/** Labour incl. the contractor's overhead, when one is set (0 on older estimates). */
export function labourTotal(summary: EstimateTotals): number {
  return (toNumber(summary.labour_cost) ?? 0) + (toNumber(summary.labour_overhead) ?? 0);
}

/**
 * Material part of a BOQ line / section / floor: `amount − labour_cost`.
 * Works for estimates made before labour was priced (amount was material only).
 */
export function materialPart(x: { amount?: Money; labour_cost?: Money }): number {
  return (toNumber(x.amount) ?? 0) - (toNumber(x.labour_cost) ?? 0);
}
