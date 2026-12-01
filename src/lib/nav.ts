import {
  CalendarClock,
  Folder,
  LayoutDashboard,
  Receipt,
  Settings,
  type LucideIcon,
} from "lucide-react";

export type NavPath = "/dashboard" | "/projects" | "/entries" | "/recurring" | "/settings";

/** One source for the route → icon pairing, used by the sidebar and the page headers. */
export const NAV_ITEMS: { to: NavPath; label: string; icon: LucideIcon }[] = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/projects", label: "Projects", icon: Folder },
  { to: "/entries", label: "Entries", icon: Receipt },
  { to: "/recurring", label: "Recurring", icon: CalendarClock },
  { to: "/settings", label: "Settings", icon: Settings },
];

export function navIcon(to: NavPath): LucideIcon {
  return NAV_ITEMS.find((item) => item.to === to)!.icon;
}
