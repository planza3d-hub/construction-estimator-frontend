import * as React from "react";
import Link from "next/link";
import { AlertTriangle, RotateCw, WifiOff, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { ApiError, errorMessage } from "@/lib/api";
import { Button } from "./button";

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  compact,
}: {
  icon: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  compact?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        compact ? "gap-2 px-6 py-8" : "gap-3 px-6 py-16",
        className,
      )}
    >
      <div className="relative">
        <div className="absolute inset-0 -z-0 scale-150 rounded-full bg-primary/10 blur-2xl" aria-hidden />
        <div className="relative flex size-12 items-center justify-center rounded-2xl border bg-card text-primary shadow-sm [&_svg]:size-5">
          {icon}
        </div>
      </div>
      <div className="mt-1 space-y-1">
        <p className="text-sm font-semibold">{title}</p>
        {description && <p className="mx-auto max-w-sm text-[13px] text-muted-foreground">{description}</p>}
      </div>
      {action && <div className="mt-2 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  );
}

export function ErrorState({
  error,
  onRetry,
  title,
  className,
  compact,
}: {
  error: unknown;
  onRetry?: () => void;
  title?: string;
  className?: string;
  compact?: boolean;
}) {
  const network = error instanceof ApiError && error.isNetwork;
  // trying again does not help here
  if (error instanceof ApiError && error.status === 403)
    return (
      <EmptyState
        compact={compact}
        className={className}
        icon={<Lock />}
        title="This is not part of your role"
        description="An administrator can change your role under Settings."
        action={
          <Button asChild variant="outline" size="sm">
            <Link href="/dashboard">Back to the dashboard</Link>
          </Button>
        }
      />
    );
  return (
    <EmptyState
      compact={compact}
      className={className}
      icon={network ? <WifiOff className="text-danger" /> : <AlertTriangle className="text-danger" />}
      title={title ?? (network ? "Server unreachable" : "Couldn't load this")}
      description={errorMessage(error)}
      action={
        onRetry && (
          <Button variant="outline" size="sm" onClick={onRetry}>
            <RotateCw /> Try again
          </Button>
        )
      }
    />
  );
}
