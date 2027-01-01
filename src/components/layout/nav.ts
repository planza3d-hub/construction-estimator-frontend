import type { Do } from "@/lib/auth";
import { BookOpenText, Flame, Rotate3d, type LucideIcon } from "lucide-react";
import { Dashboard, Projects, PlanMaker, DesignStudio, RoomConcepts, FrontElevation, Sites, Documents, Marketing, Rates, Settings, HelpCenter } from "@/components/brand/icons";

type Destination = { href: string; label: string; icon: LucideIcon; exact?: boolean; needs?: Do; group?: "Design" | "Business" | "Account" };
export const NAV: Destination[] = [
  { href: "/dashboard", label: "Dashboard", icon: Dashboard, exact: true },
  { href: "/projects", label: "Projects", icon: Projects },
  { href: "/planner", label: "Plan maker", icon: PlanMaker, group: "Design" },
  { href: "/design", label: "Design studio", icon: DesignStudio, group: "Design" },
  { href: "/concepts", label: "Room concepts", icon: RoomConcepts, group: "Design" },
  { href: "/fronts", label: "Front elevation", icon: FrontElevation, group: "Design" },
  { href: "/trends", label: "Trends", icon: Flame, group: "Design" },
  { href: "/sites", label: "Sites", icon: Sites, group: "Business" },
  { href: "/documents", label: "Documents", icon: Documents, group: "Business" },
  { href: "/marketing", label: "Marketing", icon: Marketing, needs: "see_marketing", group: "Business" },
  { href: "/visits", label: "Property visits", icon: Rotate3d, group: "Business" },
  { href: "/rates", label: "Rates", icon: Rates, needs: "see_cost", group: "Business" },
  { href: "/norms", label: "Norms", icon: BookOpenText, group: "Business" },
  { href: "/settings", label: "Settings", icon: Settings, group: "Account" },
  { href: "/help", label: "Help center", icon: HelpCenter, group: "Account" },
];

export function isActive(pathname: string, href: string, exact?: boolean): boolean {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}
