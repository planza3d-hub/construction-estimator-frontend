import type { Metadata } from "next";
import { CreatePage } from "@/components/marketing/studio/create";

export const metadata: Metadata = { title: "Create posts" };
export const instant = false;

export default function Page() {
  return <CreatePage />;
}
