import type { Metadata } from "next";
import { WhatsappPage } from "@/components/marketing/whatsapp";

export const metadata: Metadata = { title: "WhatsApp" };
export const instant = false;

export default function Page() {
  return <WhatsappPage />;
}
