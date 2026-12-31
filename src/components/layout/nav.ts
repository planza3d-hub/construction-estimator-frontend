import type { Do } from "@/lib/auth";
import { Calculator, FolderKanban, LayoutDashboard, Megaphone, BookOpenText, HardHat, PencilRuler, Settings, Shapes, Wand2, Building2, FileText, Flame, Rotate3d, LifeBuoy } from "lucide-react";

/** `group` starts a new block in the menu. */
export const NAV: { href: string; label: string; icon: typeof Settings; exact?: boolean; needs?: Do; group?: string }[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/trends", label: "Trends", icon: Flame, group: "Design" },
  { href: "/planner", label: "Plan maker", icon: Shapes },
  { href: "/design", label: "Design studio", icon: PencilRuler },
  { href: "/concepts", label: "Room concepts", icon: Wand2 },
  { href: "/fronts", label: "Front elevation", icon: Building2 },
  { href: "/sites", label: "Sites", icon: HardHat, group: "Business" },
  { href: "/visits", label: "Property visits", icon: Rotate3d },
  { href: "/documents", label: "Documents", icon: FileText },
  { href: "/marketing", label: "Marketing", icon: Megaphone, needs: "see_marketing" },
  { href: "/rates", label: "Rates", icon: Calculator, needs: "see_cost", group: "Company" },
  { href: "/norms", label: "Norms", icon: BookOpenText },
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/help", label: "Help center", icon: LifeBuoy },
];

export function isActive(pathname: string, href: string, exact?: boolean): boolean {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}
