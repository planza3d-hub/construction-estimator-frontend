import { Calculator, FolderKanban, LayoutDashboard, Megaphone, BookOpenText, PencilRuler, Settings, Wand2 } from "lucide-react";

export const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/design", label: "Design studio", icon: PencilRuler },
  { href: "/concepts", label: "Room concepts", icon: Wand2 },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/marketing", label: "Marketing", icon: Megaphone },
  { href: "/rates", label: "Rates", icon: Calculator },
  { href: "/norms", label: "Norms", icon: BookOpenText },
  { href: "/settings", label: "Settings", icon: Settings },
] as const;

export function isActive(pathname: string, href: string, exact?: boolean): boolean {
  return exact ? pathname === href : pathname === href || pathname.startsWith(`${href}/`);
}
