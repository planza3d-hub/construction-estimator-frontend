import type { Metadata } from "next";
import { Suspense } from "react";
import { DocumentsHome } from "@/components/documents/home";

export const metadata: Metadata = { title: "Documents" };

export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={null}>
      <DocumentsHome />
    </Suspense>
  );
}
