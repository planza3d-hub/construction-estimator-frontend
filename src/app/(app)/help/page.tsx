import type { Metadata } from "next";
import { HelpHome } from "@/components/help/home";

export const metadata: Metadata = { title: "Help center" };

export const instant = false;

export default function Page() {
  return <HelpHome />;
}
