import type { Metadata } from "next";
import { Welcome } from "@/components/welcome/welcome";
import { BRAND } from "@/components/welcome/brand";

export const metadata: Metadata = {
  title: { absolute: `${BRAND}: floor plan to walkthrough and BOQ` },
  description: "Upload a floor plan. Walk through the home in realistic 3D, design every room, and get a bill of quantities that shows its working.",
  openGraph: { title: BRAND, description: "Walk into the home while it's still a drawing.", type: "website" },
};

export default function WelcomePage() {
  return <Welcome />;
}
