import { MarketingFrame } from "@/components/marketing/frame";

export const instant = false;

export default function Layout({ children }: { children: React.ReactNode }) {
  return <MarketingFrame>{children}</MarketingFrame>;
}
