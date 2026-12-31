import type { Metadata } from "next";
import { RequestPage } from "@/components/help/request";

export const metadata: Metadata = { title: "Your request" };

export const instant = false;

export default function Page() {
  return <RequestPage />;
}
