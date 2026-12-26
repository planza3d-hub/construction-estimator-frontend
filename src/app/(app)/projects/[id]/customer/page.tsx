import type { Metadata } from "next";
import { CustomerSettingsPage } from "@/components/works/customer-settings";

export const metadata: Metadata = { title: "Customer page" };

// Signed-in pages check the session in the browser (see the estimate page).
export const instant = false;

export default function Page() {
  return <CustomerSettingsPage />;
}
