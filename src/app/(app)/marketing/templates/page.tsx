import type { Metadata } from "next";
import { TemplatesPage } from "@/components/marketing/templates";

export const metadata: Metadata = { title: "Templates" };
export const instant = false;

export default function Page() {
  return <TemplatesPage />;
}
