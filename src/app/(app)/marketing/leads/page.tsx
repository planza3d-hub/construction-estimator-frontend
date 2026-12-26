import type { Metadata } from "next";
import { LeadsPage } from "@/components/marketing/leads";

export const metadata: Metadata = { title: "Leads" };
export const instant = false;

export default function Page() {
  return <LeadsPage />;
}
