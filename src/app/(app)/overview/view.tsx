"use client";
import { ahead } from "@/lib/advice/advice";
import { useT } from "@/lib/hooks";
import { HourlyChart } from "@/components/weather/charts";
import { DayList } from "@/components/weather/DayList";
import { ForYou } from "@/components/weather/ForYou";
import { Hero } from "@/components/weather/Hero";
import { Metrics } from "@/components/weather/Metrics";
import { OfficialBanner } from "@/components/weather/OfficialBanner";
import { RiskHorizon } from "@/components/weather/RiskHorizon";
import { RiskSummary } from "@/components/weather/RiskSummary";
import { SourceLine, WithWeather } from "@/components/weather/WithWeather";
import { KindTag, Panel, Skeleton } from "@/components/ui";

export function Overview() {
  const t = useT();
  return (
    <WithWeather skeleton={<div className="grid gap-5 lg:grid-cols-3"><Skeleton className="h-[25rem] lg:col-span-2" /><Skeleton className="h-[25rem]" /><Skeleton className="h-72 lg:col-span-3" /></div>}>
      {({ place, b, risk, f }) => (
        <div className="space-y-5">
          <OfficialBanner place={place} timezone={b.timezone} />
          <div className="grid gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]"><Hero place={place} b={b} f={f} /><RiskSummary risk={risk} f={f} /></div>
          <Panel title={t("ui.timeline")} aside={<KindTag kind="derived" />}><RiskHorizon risk={risk} f={f} limit={6} /></Panel>
          <Metrics b={b} f={f} />
          <div className="grid gap-5 lg:grid-cols-2">
            <Panel title={t("ui.week")} aside={<KindTag kind="forecast" />}><DayList days={b.days.slice(0, 7)} f={f} /></Panel>
            <Panel title="Temperature and rain, 48 hours" aside={<KindTag kind="forecast" />}><HourlyChart hours={ahead(b, 48)} f={f} metric="temp" height={190} /><div className="mt-5"><HourlyChart hours={ahead(b, 48)} f={f} metric="rain" height={130} /></div></Panel>
          </div>
          <ForYou b={b} risk={risk} f={f} />
          <SourceLine b={b} f={f} />
        </div>
      )}
    </WithWeather>
  );
}
