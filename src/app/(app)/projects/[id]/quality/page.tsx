import type { Metadata } from "next";
import { QualityPage } from "@/components/works/quality";

export const metadata: Metadata = { title: "Quality" };

// Signed-in pages check the session in the browser (see the estimate page).
export const instant = false;

export default function Page() {
  return <QualityPage />;
}
