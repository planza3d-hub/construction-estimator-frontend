import type { Metadata } from "next";
import { Suspense } from "react";
import { OpenRequest } from "@/components/help/open";

export const metadata: Metadata = { title: "Your request", robots: { index: false, follow: false }, referrer: "no-referrer" };

export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={null}>
      <OpenRequest />
    </Suspense>
  );
}
