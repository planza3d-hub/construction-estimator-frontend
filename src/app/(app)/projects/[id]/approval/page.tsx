import type { Metadata } from "next";
import ClientPage from "./_client";

export const metadata: Metadata = { title: "Government approval" };

// Signed-in pages check the session in the browser, so there is no server-rendered
// segment for Next to validate for instant navigation.
export const instant = false;

export default function Page() {
  return <ClientPage />;
}
