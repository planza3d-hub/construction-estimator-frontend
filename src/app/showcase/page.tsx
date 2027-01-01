import type { Metadata } from "next";
import { Welcome } from "@/components/welcome/welcome";

export const metadata: Metadata = {
  title: "Interactive product tour",
  description: "Explore a sample floor plan, step through room ideas and inspect a bill of quantities, line by line.",
};

export default function ShowcasePage() {
  return <Welcome />;
}
