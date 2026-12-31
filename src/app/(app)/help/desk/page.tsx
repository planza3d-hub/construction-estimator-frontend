import type { Metadata } from "next";
import { Desk } from "@/components/help/desk";

export const metadata: Metadata = { title: "Inbox" };

export const instant = false;

export default function Page() {
  return <Desk />;
}
