import type { Metadata } from "next";
import { VisitsHome } from "@/components/visits/home";

export const metadata: Metadata = { title: "Property visits" };

export const instant = false;

export default function Page() {
  return <VisitsHome />;
}
