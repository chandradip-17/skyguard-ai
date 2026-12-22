"use client";
import { useEffect } from "react";
import { api, weatherUrl } from "@/lib/hooks";
import { localeOf, translator } from "@/lib/i18n";
import { diff, snapshot } from "@/lib/notices";
import { assess } from "@/lib/risk/engine";
import { useStore, type Notice } from "@/lib/store";
import type { Place, WeatherBundle } from "@/lib/weather/types";
import { formatter } from "@/lib/weather/units";

const EVERY = 600000;

async function check(place: Place, isCurrent: boolean): Promise<Notice[]> {
  const b = await api<WeatherBundle>(weatherUrl(place));
  const s = useStore.getState();
  const f = formatter(s.units, localeOf(s.lang), b.timezone);
  const r = assess(b);
  const found = diff(place, b, r, s.snapshots[place.id], isCurrent, translator(s.lang), f);
  const snap = snapshot(b, r, f);
  if (snap) useStore.setState((x) => ({ snapshots: { ...x.snapshots, [place.id]: snap } }));
  return found.filter((n) => s.notify[n.kind]);
}

/** Watches the current and saved places while the app is open. There is no background service, and Settings says so. */
export function NoticeWatcher() {
  const placeId = useStore((s) => s.place?.id);
  useEffect(() => {
    if (!placeId) return;
    let live = true;
    const sweep = async () => {
      const { place, favorites } = useStore.getState();
      if (!place) return;
      const list = [place, ...favorites.filter((p) => p.id !== place.id)];
      for (const p of list) {
        if (!live) return;
        const found = await check(p, p.id === place.id).catch(() => []);
        if (!found.length) continue;
        useStore.setState((s) => {
          // The same news for the same place is replaced, not repeated.
          const key = (n: Notice) => n.id.split(":").slice(0, 2).join(":");
          const fresh = new Set(found.map(key));
          return { inbox: [...found, ...s.inbox.filter((n) => !fresh.has(key(n)))].slice(0, 60) };
        });
        if (useStore.getState().browserNotify && "Notification" in window && Notification.permission === "granted") {
          for (const n of found.filter((x) => x.level === "HIGH" || x.level === "EXTREME").slice(0, 2)) {
            try { new Notification(`${n.place}: ${n.title}`, { body: `${n.body} SKYGUARD estimate, not an official warning.`, tag: n.id }); } catch { /* some mobile browsers only allow this from a service worker */ }
          }
        }
      }
    };
    const first = setTimeout(sweep, 2500);
    const id = setInterval(sweep, EVERY);
    return () => { live = false; clearTimeout(first); clearInterval(id); };
  }, [placeId]);
  return null;
}
