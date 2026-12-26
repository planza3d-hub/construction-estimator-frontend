import { cn } from "@/lib/utils";

/** A plan of one room with its door open. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <span className={cn("flex size-8 shrink-0 items-center justify-center rounded-md bg-brand text-brand-foreground", className)} aria-hidden>
      <svg viewBox="0 0 32 32" className="size-[62%]" fill="currentColor">
        <path d="M2 30V2h28v28H19V17h-7v13z" />
      </svg>
    </span>
  );
}
