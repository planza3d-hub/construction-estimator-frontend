import type { Metadata } from "next";
import { ContractorsPage } from "@/components/works/contractors";

export const metadata: Metadata = { title: "Contractors" };

// Signed-in pages check the session in the browser (see the estimate page).
export const instant = false;

export default function Page() {
  return <ContractorsPage />;
}
