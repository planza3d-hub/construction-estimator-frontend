import type { Metadata } from "next";
import { VisitDesk } from "@/components/visits/desk";

export const metadata: Metadata = { title: "Property visit" };

export const instant = false;

export default function Page() {
  return <VisitDesk />;
}
