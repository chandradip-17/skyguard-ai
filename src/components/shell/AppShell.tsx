"use client";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import { Bell, Menu, PanelLeftClose, PanelLeftOpen, UserRound, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useHydrated, useT } from "@/lib/hooks";
import { useStore } from "@/lib/store";
import { useAuth } from "@/lib/supabase/auth";
import { Logo, Mark } from "../Logo";
import { cx, Skeleton } from "../ui";
import { DemoGuide } from "./DemoGuide";
import { Inbox } from "./Inbox";
import { LocationSearch } from "./LocationSearch";
import { MOBILE, NAV } from "./nav";
import { NoticeWatcher } from "./NoticeWatcher";
import { useFirstPlace } from "./useFirstPlace";

export function AppShell({ children }: { children: ReactNode }) {
  const ready = useHydrated();
  return (
    <MotionConfig reducedMotion="user">
      {ready ? <Shell>{children}</Shell> : <Frame />}
    </MotionConfig>
  );
}

/** Same outline as the real shell, so nothing jumps when saved settings load. */
const Frame = () => (
  <div className="flex min-h-dvh">
    <div className="hidden w-60 shrink-0 border-r border-line p-4 lg:block"><Logo /></div>
    <div className="mx-auto w-full max-w-7xl p-4 sm:p-6"><p className="sr-only" role="status">Loading SKYGUARD AI</p><Skeleton className="h-11 rounded-control" /><Skeleton className="mt-6 h-80" /><Skeleton className="mt-5 h-60" /></div>
  </div>
);

function Shell({ children }: { children: ReactNode }) {
  useFirstPlace();
  const t = useT();
  const path = usePathname();
  const { collapsed, set, inbox, lang } = useStore();
  const { user } = useAuth();
  const [panel, setPanel] = useState<"inbox" | "menu" | null>(null);
  const unread = inbox.filter((n) => !n.read).length;

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);

  const item = (n: (typeof NAV)[number], mini: boolean, onClick?: () => void) => {
    const on = path === n.href;
    return (
      <Link key={n.href} href={n.href} onClick={onClick} aria-current={on ? "page" : undefined} title={mini ? t(n.key) : undefined}
        className={cx("flex min-h-11 items-center gap-3 rounded-control px-3 transition-colors duration-150", on ? "bg-raised font-medium text-ink" : "text-ink-2 hover:bg-raised/60 hover:text-ink", mini && "justify-center")}>
        <n.icon aria-hidden className={cx("size-5 shrink-0", on && "text-cyan")} />
        <span className={mini ? "sr-only" : "truncate"}>{t(n.key)}</span>
      </Link>
    );
  };

  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="skip-link rounded-control bg-sky px-4 py-2 font-semibold text-on-sky">Skip to content</a>
      <aside className={cx("sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-surface/50 p-3 lg:flex", collapsed ? "w-[72px]" : "w-60")}>
        <Link href="/" aria-label="SKYGUARD AI home" className={cx("mb-5 mt-1 flex min-h-10 items-center rounded-control", collapsed ? "justify-center" : "px-2")}>{collapsed ? <Mark /> : <Logo />}</Link>
        <nav aria-label="Main" className="flex flex-1 flex-col gap-1 overflow-y-auto">{NAV.map((n) => item(n, collapsed))}</nav>
        <button type="button" onClick={() => set({ collapsed: !collapsed })} aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"} className={cx("flex min-h-11 items-center gap-3 rounded-control px-3 text-ink-3 hover:bg-raised hover:text-ink", collapsed && "justify-center")}>
          {collapsed ? <PanelLeftOpen className="size-5" /> : <><PanelLeftClose className="size-5" />{t("ui.collapse")}</>}
        </button>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur-md">
          <div className="mx-auto flex w-full max-w-7xl items-center gap-2 px-4 py-3 sm:gap-3 sm:px-6">
            <Link href="/" aria-label="SKYGUARD AI home" className="lg:hidden"><Mark className="size-9" /></Link>
            <div className="min-w-0 max-w-lg flex-1"><LocationSearch /></div>
            <div className="ml-auto flex items-center gap-1">
              <button type="button" onClick={() => setPanel("inbox")} aria-label={unread ? `Notifications, ${unread} unread` : "Notifications"} className="relative grid size-11 place-items-center rounded-control text-ink-2 hover:bg-raised hover:text-ink">
                <Bell className="size-5" />
                {unread > 0 && <span className="tnum absolute right-1 top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-sky px-1 text-[11px] font-bold text-on-sky">{Math.min(99, unread)}</span>}
              </button>
              <Link href={user ? "/settings#account" : "/login"} className="flex min-h-11 items-center gap-2 rounded-control px-3 text-sm text-ink-2 hover:bg-raised hover:text-ink">
                <UserRound aria-hidden className="size-5" /><span className="hidden sm:inline">{user ? "Account" : t("ui.guest")}</span><span className="sr-only sm:hidden">{user ? "Account" : "Guest, sign in"}</span>
              </Link>
            </div>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-7xl flex-1 px-4 pb-28 pt-6 outline-none sm:px-6 lg:pb-12">
          <motion.div key={path} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22, ease: "easeOut" }}>{children}</motion.div>
        </main>
      </div>

      <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden">
        {NAV.filter((n) => MOBILE.includes(n.href)).map((n) => (
          <Link key={n.href} href={n.href} aria-current={path === n.href ? "page" : undefined} className={cx("flex min-h-16 min-w-0 flex-col items-center justify-center gap-1 px-1 text-xs", path === n.href ? "text-ink" : "text-ink-3")}>
            <n.icon aria-hidden className={cx("size-5", path === n.href && "text-cyan")} /><span className="max-w-full truncate">{t(n.key === "nav.alerts" ? "nav.alertsShort" : n.key)}</span>
          </Link>
        ))}
        <button type="button" onClick={() => setPanel("menu")} aria-expanded={panel === "menu"} className="flex min-h-16 flex-col items-center justify-center gap-1 text-xs text-ink-3"><Menu aria-hidden className="size-5" />More</button>
      </nav>

      <AnimatePresence>
        {panel && (
          <Sheet key={panel} title={panel === "inbox" ? "Notifications" : "All sections"} close={() => setPanel(null)} side={panel === "inbox"}>
            {panel === "inbox" ? <Inbox close={() => setPanel(null)} /> : <div className="grid grid-cols-1 gap-1">{NAV.map((n) => item(n, false, () => setPanel(null)))}</div>}
          </Sheet>
        )}
      </AnimatePresence>
      <NoticeWatcher />
      <DemoGuide />
    </div>
  );
}

function Sheet({ title, close, side, children }: { title: string; close: () => void; side: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    return () => d?.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={(e) => { e.preventDefault(); close(); }} onClick={(e) => { if (e.target === ref.current) close(); }}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-transparent text-ink backdrop:bg-black/60">
      <motion.div initial={side ? { x: "100%" } : { y: "100%" }} animate={{ x: 0, y: 0 }} exit={side ? { x: "100%" } : { y: "100%" }} transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}
        className={cx("absolute flex flex-col border-line-strong bg-surface p-5", side ? "inset-y-0 right-0 w-full max-w-md border-l" : "inset-x-0 bottom-0 max-h-[85dvh] rounded-t-3xl border-t")}>
        <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-semibold">{title}</h2><button type="button" onClick={close} aria-label="Close" className="grid size-11 place-items-center rounded-control text-ink-2 hover:bg-raised hover:text-ink"><X className="size-5" /></button></div>
        <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
      </motion.div>
    </dialog>
  );
}
