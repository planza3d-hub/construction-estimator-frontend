"use client";
import * as React from "react";
import { Slider as S } from "radix-ui";
import { cn } from "@/lib/utils";

export function Slider({ className, ...props }: React.ComponentProps<typeof S.Root>) {
  return (
    <S.Root className={cn("relative flex w-full touch-none select-none items-center", className)} {...props}>
      <S.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-muted">
        <S.Range className="absolute h-full bg-primary" />
      </S.Track>
      <S.Thumb className="block size-4 rounded-full border-2 border-primary bg-card shadow transition focus-visible:outline-none focus-visible:ring-3 focus-visible:ring-ring/30" />
    </S.Root>
  );
}
