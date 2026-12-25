import { Suspense } from "react";
import { AppShell, ShellSkeleton } from "@/components/layout/app-shell";

export default function AuthedLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
