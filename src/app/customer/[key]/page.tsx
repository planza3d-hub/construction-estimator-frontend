import type { Metadata } from "next";
import { Suspense } from "react";
import { CustomerView } from "@/components/works/customer-view";

// The address is the key, so it goes to no search engine and no other site.
export const metadata: Metadata = { title: { absolute: "Your home" }, description: "Progress, payments and approvals", robots: { index: false, follow: false }, referrer: "no-referrer" };

export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={null}>
      <CustomerView />
    </Suspense>
  );
}
