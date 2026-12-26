import type { Metadata } from "next";
import { PaymentsPage } from "@/components/works/payments";

export const metadata: Metadata = { title: "Payments" };

// Signed-in pages check the session in the browser (see the estimate page).
export const instant = false;

export default function Page() {
  return <PaymentsPage />;
}
