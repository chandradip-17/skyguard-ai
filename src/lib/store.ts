"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { Profile } from "./advice/advice";
import type { Lang } from "./i18n";
import type { Level } from "./risk/engine";
import type { HazardId } from "./risk/thresholds";
import type { Place } from "./weather/types";
import { METRIC, type Units } from "./weather/units";

export type NoticeKind = "rain" | "temperature" | "heat" | "severe" | "forecast" | "saved";
export interface Notice { id: string; kind: NoticeKind; title: string; body: string; at: number; read: boolean; placeId: string; place: string; level?: Level }

export interface Report {
  id: string;
  category: string;
  description: string;
  lat: number;
  lon: number;
  area: string;
  createdAt: string;
  image?: string | null;
  status: "unverified" | "corroborated" | "verified" | "rejected";
  confirmations: number;
  mine?: boolean;
  /** Where the report lives. Demo reports are never mixed in without a label. */
  origin: "device" | "shared" | "demo";
}

/** What the forecast said last time, so the next refresh can spot a change. */
export interface Snapshot { at: number; tmaxTomorrow: number; rainTomorrow: number; levels: Partial<Record<HazardId, Level>>; dayKey: string }

export interface State {
  place: Place | null;
  /** How the place was chosen, so a guess is never shown as a fact. */
  placeFrom: "timezone" | "user" | null;
  favorites: Place[];
  units: Units;
  lang: Lang;
  profile: Profile;
  notify: Record<NoticeKind, boolean>;
  browserNotify: boolean;
  inbox: Notice[];
  snapshots: Record<string, Snapshot>;
  reports: Report[];
  confirmed: string[];
  showDemoReports: boolean;
  demoStep: number | null;
  collapsed: boolean;
  /** The account whose data is on this device, or null for a guest. */
  account: string | null;
  /** True while this device has changes the account has not received. */
  unsynced: boolean;
  set: (p: Partial<State>) => void;
  choose: (p: Place) => void;
  toggleFavorite: (p: Place) => void;
}

export const MAX_FAVORITES = 12;

export const useStore = create<State>()(
  persist(
    (set) => ({
      place: null,
      placeFrom: null,
      favorites: [],
      units: METRIC,
      lang: "en",
      profile: "citizen",
      notify: { rain: true, temperature: true, heat: true, severe: true, forecast: true, saved: true },
      browserNotify: false,
      inbox: [],
      snapshots: {},
      reports: [],
      confirmed: [],
      showDemoReports: false,
      demoStep: null,
      collapsed: false,
      account: null,
      unsynced: false,
      set: (p) => set(p),
      choose: (place) => set({ place, placeFrom: "user" }),
      toggleFavorite: (p) =>
        set((s) => ({ favorites: s.favorites.some((f) => f.id === p.id) ? s.favorites.filter((f) => f.id !== p.id) : [...s.favorites, p].slice(-MAX_FAVORITES) })),
    }),
    { name: "skyguard", version: 1 },
  ),
);

/** True while this tab copies a change made in another tab, which that tab saves to the account itself. */
export let fromOtherTab = false;

// Each tab saves the whole store, so a tab with an old copy would undo what another tab just changed.
if (typeof window !== "undefined") {
  const refresh = () => { fromOtherTab = true; void useStore.persist.rehydrate(); fromOtherTab = false; };
  window.addEventListener("storage", (e) => { if (e.key === "skyguard" && e.newValue) refresh(); });
  window.addEventListener("pageshow", (e) => { if (e.persisted) refresh(); });
}
