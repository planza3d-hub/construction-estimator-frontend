import * as React from "react";
import { AlertTriangle, CircleAlert, Info, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

const styles = {
  info: { cls: "border-info/25 bg-info-soft text-info-soft-foreground", Icon: Info },
  warning: { cls: "border-warning/30 bg-warning-soft text-warning-soft-foreground", Icon: AlertTriangle },
  danger: { cls: "border-danger/25 bg-danger-soft text-danger-soft-foreground", Icon: CircleAlert },
  success: { cls: "border-success/25 bg-success-soft text-success-soft-foreground", Icon: CheckCircle2 },
} as const;

export function Callout({
  tone = "info",
  title,
  children,
  action,
  className,
  icon,
}: {
  tone?: keyof typeof styles;
  title?: React.ReactNode;
  children?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
  icon?: React.ReactNode;
}) {
  const { cls, Icon } = styles[tone];
  return (
    <div role={tone === "danger" ? "alert" : "status"} className={cn("flex gap-3 rounded-xl border p-3.5 text-sm", cls, className)}>
      <span className="mt-0.5 shrink-0 [&_svg]:size-4">{icon ?? <Icon />}</span>
      <div className="min-w-0 flex-1 space-y-1">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className="text-[13px] opacity-90">{children}</div>}
      </div>
      {action && <div className="shrink-0 self-center">{action}</div>}
    </div>
  );
}
