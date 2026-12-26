import type { Metadata } from "next";
import ClientPage from "./_client";

export const metadata: Metadata = { title: "Room concepts" };

export const instant = false;

export default function Page() {
  return <ClientPage />;
}
