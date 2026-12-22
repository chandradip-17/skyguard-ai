"use client";
import { useMemo, useSyncExternalStore } from "react";
import useSWR, { type SWRConfiguration } from "swr";
import { localeOf, translator } from "./i18n";
import { assess } from "./risk/engine";
import { useStore } from "./store";
import type { AlertFeedStatus, OfficialAlert, Place, WeatherBundle } from "./weather/types";
import { formatter } from "./weather/units";

export async function api<T>(url: string): Promise<T> {
  const res = await fetch(url).catch(() => {
    throw new Error("You seem to be offline. Check your connection and try again.");
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new Error(body?.error ?? "The server did not answer as expected.");
  return body as T;
}

const never = () => () => {};
/** False on the server and during hydration, true afterwards. Guards everything that reads the saved store. */
export const useHydrated = () => useSyncExternalStore(never, () => true, () => false);

const minute = {
  subscribe: (cb: () => void) => {
    const id = setInterval(cb, 15000);
    return () => clearInterval(id);
  },
  get: () => Math.floor(Date.now() / 60000) * 60000,
};
/** Current time to the minute. */
export const useNow = () => useSyncExternalStore(minute.subscribe, minute.get, () => 0);

const TEN_MIN = 600000;
const OPTS: SWRConfiguration = { revalidateOnFocus: false, dedupingInterval: 60000, errorRetryCount: 2, keepPreviousData: false };

export const weatherUrl = (p: { lat: number; lon: number }) => `/api/weather?lat=${p.lat.toFixed(2)}&lon=${p.lon.toFixed(2)}`;

export function useWeather(place: Place | null) {
  const { data, error, isLoading, mutate } = useSWR<WeatherBundle, Error>(place ? weatherUrl(place) : null, api, { ...OPTS, refreshInterval: TEN_MIN });
  const now = useNow();
  const hour = Math.floor(now / 3600000);
  const risk = useMemo(() => (data ? assess(data, { from: hour * 3600000 }) : null), [data, hour]);
  return { bundle: data ?? null, risk, error: error ?? null, loading: isLoading || !place, retry: () => void mutate() };
}

export interface AlertsResponse { alerts: OfficialAlert[]; feeds: AlertFeedStatus[]; elsewhere: number; checkedAt: number }

export function useOfficialAlerts(place: Place | null) {
  const q = place && new URLSearchParams({
    lat: place.lat.toFixed(3), lon: place.lon.toFixed(3), name: place.name.slice(0, 80), ...(place.countryCode ? { cc: place.countryCode } : {}), ...(place.admin ? { admin: place.admin.slice(0, 80) } : {}),
  });
  return useSWR<AlertsResponse, Error>(q ? `/api/alerts?${q}` : null, api, { ...OPTS, refreshInterval: 300000 });
}

export function useStatus() {
  return useSWR<{ ai: boolean; openweather: boolean; supabase: boolean }>("/api/status", api, { ...OPTS, revalidateIfStale: false }).data;
}

export function useT() {
  const lang = useStore((s) => s.lang);
  return useMemo(() => translator(lang), [lang]);
}

export function useFmt(timezone = "UTC") {
  const lang = useStore((s) => s.lang);
  const units = useStore((s) => s.units);
  return useMemo(() => formatter(units, localeOf(lang), timezone), [lang, units, timezone]);
}
