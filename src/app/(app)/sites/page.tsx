import type { Metadata } from "next";
import { SitesPage } from "@/components/works/sites";

export const metadata: Metadata = { title: "Sites" };

// Signed-in pages check the session in the browser (see the estimate page).
export const instant = false;

export default function Page() {
  return <SitesPage />;
}
