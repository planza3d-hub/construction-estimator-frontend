import type { Metadata } from "next";
import ClientPage from "./_client";

export const metadata: Metadata = { title: "Front elevation" };

export const instant = false;

export default function Page() {
  return <ClientPage />;
}
