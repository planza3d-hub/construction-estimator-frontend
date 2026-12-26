import type { Do } from "@/lib/auth";
import { Calculator, FolderKanban, LayoutDashboard, Megaphone, BookOpenText, HardHat, PencilRuler, Settings, Shapes, Wand2 } from "lucide-react";

export const NAV: { href: string; label: string; icon: typeof Settings; exact?: boolean; needs?: Do }[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/planner", label: "Plan maker", icon: Shapes },
  { href: "/design", label: "Design studio", icon: PencilRuler },
  { href: "/concepts", label: "Room concepts", icon: Wand2 },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/sites", label: "Sites", icon: HardHat },
  { href: "/marketing", label: "Marketing", icon: Megaphone, needs: "see_marketing" },
  { href: "/rates", label: "Rates", icon: Calculator, needs: "see_cost" },
  { href: "/norms", label: "Norms", icon: BookOpenText },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function isActive(pathname: string, href: string, exact?: boolean): boolean {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}
