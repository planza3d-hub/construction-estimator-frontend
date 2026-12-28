import type { Metadata } from "next";
import { Suspense } from "react";
import { DocumentPage } from "@/components/documents/desk";

export const metadata: Metadata = { title: "Document" };

export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={null}>
      <DocumentPage />
    </Suspense>
  );
}
