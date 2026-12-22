"use client";
import { CircleCheck, CircleX, Megaphone, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useFmt, useOfficialAlerts, useT } from "@/lib/hooks";
import type { OfficialAlert, Place } from "@/lib/weather/types";
import { Button, EmptyState, ErrorState, KindTag, Out, Panel, Skeleton } from "../ui";

const NEAR = { here: "Covers or names your area", region: "In your region", country: "Elsewhere in the country" } as const;
const TONE: Record<OfficialAlert["severity"], string> = { Extreme: "var(--color-extreme)", Severe: "var(--color-high)", Moderate: "var(--color-moderate)", Minor: "var(--color-sky)", Unknown: "var(--color-ink-3)" };

export function OfficialList({ place, timezone }: { place: Place; timezone: string }) {
  const t = useT();
  const { data, error, mutate } = useOfficialAlerts(place);
  const f = useFmt(timezone);
  const [all, setAll] = useState(false);
  if (error) return <ErrorState message={`${error.message} Check your national weather service directly.`} retry={() => void mutate()} />;
  if (!data) return <Skeleton className="h-44" />;
  const shown = all ? data.alerts : data.alerts.slice(0, 4);
  const down = data.feeds.filter((x) => !x.ok);
  return (
    <Panel title={t("ui.officialWarnings")} aside={<KindTag kind="official" />}>
      {data.alerts.length === 0 ? (
        <EmptyState icon={down.length ? CircleX : ShieldCheck} title={down.length ? "Not every feed could be checked" : `No official warning found for ${place.name}`}>
          This covers only the feeds listed below. Some countries do not publish warnings in them, so also check your national weather service.
        </EmptyState>
      ) : (
        <ul className="divide-y divide-line">
          {shown.map((a) => (
            <li key={a.id} className="flex gap-4 py-4 first:pt-0">
              <Megaphone aria-hidden className="mt-0.5 size-6 shrink-0" style={{ color: TONE[a.severity] }} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{a.event} <span className="font-normal text-ink-2">({a.severity === "Unknown" ? "severity not stated" : a.severity.toLowerCase()})</span></p>
                <p className="mt-1 text-ink-2">{a.headline}</p>
                {a.instruction && <details className="mt-1.5 text-sm text-ink-2"><summary className="cursor-pointer text-ink hover:text-sky">Official instructions</summary><p className="mt-1">{a.instruction}</p></details>}
                <p className="mt-2 text-sm text-ink-3">{NEAR[a.relevance]}. {a.area && `${a.area}. `}{a.issuer}{a.ends && `, until ${f.when(Date.parse(a.ends))}`}. <Out href={a.url}>Open the source</Out></p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {data.alerts.length > 4 && <Button className="mt-3" onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${data.alerts.length} warnings`}</Button>}
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 border-t border-line pt-4 text-sm text-ink-3">
        <span>Feeds checked at {f.time(data.checkedAt)}:</span>
        {data.feeds.map((x) => <span key={x.name} className="flex items-center gap-1.5">{x.ok ? <CircleCheck aria-hidden className="size-4 text-low" /> : <CircleX aria-hidden className="size-4 text-extreme" />}{x.name}{!x.ok && " did not answer"}</span>)}
        {data.elsewhere > 0 && <span>{data.elsewhere} more elsewhere in {place.country ?? "the country"}.</span>}
      </div>
    </Panel>
  );
}
