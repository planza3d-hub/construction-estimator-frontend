import type { Metadata, Viewport } from "next";
import { Landing } from "@/components/landing/landing";
import { BRAND } from "@/components/welcome/brand";

const title = `${BRAND} · Floor plans, 3D home design & construction estimates`;
const description = "Create floor plans, explore homes in 3D, choose interiors and estimate construction costs with local rates. Follow each project through to handover.";

export const metadata: Metadata = {
  title: { absolute: title },
  description,
  alternates: { canonical: "/" },
  openGraph: {
    url: "/",
    title, description, type: "website", siteName: BRAND,
    images: [{ url: "/brand/hero/courtyard-day.png", width: 1657, height: 923, alt: "A cutaway of a home built around a courtyard" }],
  },
  twitter: { card: "summary_large_image", title, description },
};
export const viewport: Viewport = { themeColor: "#faf9f5" };

export default function HomePage() {
  return <Landing />;
}
