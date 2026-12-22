"use client";
import type { ReactNode } from "react";
import { useFmt, useWeather } from "@/lib/hooks";
import type { RiskReport } from "@/lib/risk/engine";
import { useStore } from "@/lib/store";
import type { Place, WeatherBundle } from "@/lib/weather/types";
import type { Fmt } from "@/lib/weather/units";
import { ErrorState, Skeleton } from "../ui";

export interface Ready { place: Place; b: WeatherBundle; risk: RiskReport; f: Fmt }

/** One place for the loading, error and ready states that every weather page needs. */
export function WithWeather({ children, skeleton }: { children: (r: Ready) => ReactNode; skeleton?: ReactNode }) {
  const place = useStore((s) => s.place);
  const { bundle, risk, error, retry } = useWeather(place);
  const f = useFmt(bundle?.timezone);
  if (place && bundle && risk) return <>{children({ place, b: bundle, risk, f })}</>;
  if (error) return <ErrorState message={error.message} retry={retry} />;
  return <><p role="status" className="sr-only">Loading live weather</p>{skeleton ?? <><Skeleton className="h-96" /><Skeleton className="mt-5 h-64" /></>}</>;
}

export function SourceLine({ b, f }: { b: WeatherBundle; f: Fmt }) {
  return (
    <p className="text-sm text-ink-3">
      Data from <a className="underline underline-offset-4 hover:text-ink" href={b.source.url} target="_blank" rel="noopener noreferrer">{b.source.name}</a>, fetched {f.time(b.fetchedAt)} local time. {b.source.note}. One model cell covers roughly 1 to 25 km, so conditions on your street can differ.
      {b.missing.length > 0 && ` Not available right now: ${b.missing.join(", ")}.`}
    </p>
  );
}
