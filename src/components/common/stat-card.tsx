import * as React from "react";
import { cn } from "@/lib/utils";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

/** KPI tile: sentence-case label, semibold value (proportional figures), optional sub line. */
export function StatCard({
  label,
  value,
  sub,
  icon,
  loading,
  className,
  hero,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon?: React.ReactNode;
  loading?: boolean;
  className?: string;
  hero?: boolean;
}) {
  return (
    <Card className={cn("relative overflow-hidden rounded-2xl p-4 sm:p-5", className)}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-[13px] font-medium text-muted-foreground">{label}</p>
        {icon && (
          <span className="hidden size-10 items-center sm:flex justify-center rounded-lg bg-primary-soft text-primary-soft-foreground [&_svg]:size-5">
            {icon}
          </span>
        )}
      </div>
      {loading ? (
        <>
          <Skeleton className="mt-3 h-7 w-28" />
          <Skeleton className="mt-2 h-3.5 w-20" />
        </>
      ) : (
        <>
          <p className={cn("mt-1.5 break-words font-display font-extrabold tracking-tight", hero ? "text-3xl sm:text-4xl" : "text-2xl sm:text-3xl")}>{value}</p>
          {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
        </>
      )}
    </Card>
  );
}
