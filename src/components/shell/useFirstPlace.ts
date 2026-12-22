"use client";
import { useEffect } from "react";
import { api } from "@/lib/hooks";
import { useStore } from "@/lib/store";
import type { Place } from "@/lib/weather/types";

const FALLBACK: Place = { id: "2643743", name: "London", admin: "England", country: "United Kingdom", countryCode: "GB", lat: 51.50853, lon: -0.12574 };

/** On the first visit, guess a city from the browser's time zone. No location permission is asked for. */
export function useFirstPlace() {
  const missing = useStore((s) => !s.place);
  useEffect(() => {
    if (!missing) return;
    let live = true;
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    // Some systems still report the pre-1993 spelling.
    const city = (tz.split("/").pop() ?? "").replaceAll("_", " ").replace("Calcutta", "Kolkata");
    const done = (place: Place) => { if (live && !useStore.getState().place) useStore.setState({ place, placeFrom: "timezone" }); };
    if (!tz.includes("/") || tz.startsWith("Etc")) done(FALLBACK);
    else api<{ results: Place[] }>(`/api/geocode?q=${encodeURIComponent(city)}`).then((r) => done(r.results[0] ?? FALLBACK)).catch(() => done(FALLBACK));
    return () => { live = false; };
  }, [missing]);
}
