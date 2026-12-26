import type { Metadata } from "next";
import { CallsPage } from "@/components/marketing/calls";

export const metadata: Metadata = { title: "AI calls" };
export const instant = false;

export default function Page() {
  return <CallsPage />;
}
