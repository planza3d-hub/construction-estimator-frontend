import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { TourPage } from "@/components/visits/tour-page";

// The address is the key, so it goes to no search engine and no other site.
export const metadata: Metadata = { title: { absolute: "Your home visit" }, description: "Walk through the home from where you are", robots: { index: false, follow: false }, referrer: "no-referrer" };
// two fingers look closer at the home, not at the page
export const viewport: Viewport = { width: "device-width", initialScale: 1, maximumScale: 1, themeColor: "#15181b" };

export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={<div className="h-dvh bg-[#15181b]" />}>
      <TourPage />
    </Suspense>
  );
}
