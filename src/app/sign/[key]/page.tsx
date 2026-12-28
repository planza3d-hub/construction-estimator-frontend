import type { Metadata } from "next";
import { Suspense } from "react";
import { SignPage } from "@/components/documents/sign-page";

// The address is the key, so it goes to no search engine and no other site.
export const metadata: Metadata = { title: { absolute: "A document for you" }, description: "Read and sign", robots: { index: false, follow: false }, referrer: "no-referrer" };

export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={null}>
      <SignPage />
    </Suspense>
  );
}
