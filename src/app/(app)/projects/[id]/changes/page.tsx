import type { Metadata } from "next";
import { ChangesPage } from "@/components/works/changes";

export const metadata: Metadata = { title: "Extra work" };

// Signed-in pages check the session in the browser (see the estimate page).
export const instant = false;

export default function Page() {
  return <ChangesPage />;
}
