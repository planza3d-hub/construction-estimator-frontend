import type { Metadata } from "next";
import { AdsPage } from "@/components/marketing/ads";

export const metadata: Metadata = { title: "Ads" };
export const instant = false;

export default function Page() {
  return <AdsPage />;
}
