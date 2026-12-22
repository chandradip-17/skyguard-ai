import { AppShell } from "@/components/shell/AppShell";
import { AuthProvider } from "@/lib/supabase/auth";

/** The shell renders after hydration because every page depends on settings saved in this browser, so pages opt out too. */
export const instant = false;

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AuthProvider><AppShell>{children}</AppShell></AuthProvider>;
}
