import type { Metadata } from "next";
import { Suspense } from "react";
import { OpenAsk } from "@/components/help/open";

export const metadata: Metadata = { title: "Help", description: "Tell us what is wrong. You get an answer from our team." };

export const instant = false;

export default function Page() {
  return (
    <Suspense fallback={null}>
      <OpenAsk />
    </Suspense>
  );
}
