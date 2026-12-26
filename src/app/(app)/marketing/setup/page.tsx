import type { Metadata } from "next";
import { SetupPage } from "@/components/marketing/setup";

export const metadata: Metadata = { title: "Marketing set up" };
export const instant = false;

export default function Page() {
  return <SetupPage />;
}
