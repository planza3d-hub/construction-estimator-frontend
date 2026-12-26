import type { Metadata } from "next";
import { ProgressPage } from "@/components/works/progress";

export const metadata: Metadata = { title: "Progress" };

// Signed-in pages check the session in the browser (see the estimate page).
export const instant = false;

export default function Page() {
  return <ProgressPage />;
}
