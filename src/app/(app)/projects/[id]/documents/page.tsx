import type { Metadata } from "next";
import { ProjectDocuments } from "@/components/documents/project-documents";

export const metadata: Metadata = { title: "Documents" };

// Signed-in pages check the session in the browser (see the estimate page).
export const instant = false;

export default function Page() {
  return <ProjectDocuments />;
}
