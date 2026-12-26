import type { Metadata } from "next";
import { OverviewPage } from "@/components/marketing/overview";

export const metadata: Metadata = { title: "Marketing" };
export const instant = false;

export default function Page() {
  return <OverviewPage />;
}
