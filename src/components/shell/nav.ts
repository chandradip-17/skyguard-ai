import { CloudSun, GitCompareArrows, LayoutDashboard, Map as MapIcon, Settings, Siren, Sparkles, Thermometer, Users, type LucideIcon } from "lucide-react";
import type { Key } from "@/lib/i18n";

export const NAV: { href: string; key: Key; icon: LucideIcon }[] = [
  { href: "/overview", key: "nav.overview", icon: LayoutDashboard },
  { href: "/forecast", key: "nav.forecast", icon: CloudSun },
  { href: "/map", key: "nav.map", icon: MapIcon },
  { href: "/assistant", key: "nav.assistant", icon: Sparkles },
  { href: "/alerts", key: "nav.alerts", icon: Siren },
  { href: "/community", key: "nav.community", icon: Users },
  { href: "/compare", key: "nav.compare", icon: GitCompareArrows },
  { href: "/climate", key: "nav.climate", icon: Thermometer },
  { href: "/settings", key: "nav.settings", icon: Settings },
];
export const MOBILE = ["/overview", "/map", "/assistant", "/alerts"];
