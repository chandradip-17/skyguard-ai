"use client";
import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { KindTag, LevelBadge, PageHead, Panel } from "@/components/ui";
import { Checklist } from "@/components/weather/Checklist";
import { HazardCard } from "@/components/weather/HazardCard";
import { OfficialList } from "@/components/weather/OfficialList";
import { Replay } from "@/components/weather/Replay";
import { RiskHorizon } from "@/components/weather/RiskHorizon";
import { Simulator } from "@/components/weather/Simulator";
import { SourceLine, WithWeather, type Ready } from "@/components/weather/WithWeather";

export const Alerts = () => <WithWeather>{(r) => <Body key={r.place.id} {...r} />}</WithWeather>;

function Body({ place, b, risk, f }: Ready) {
  const scenario = useSearchParams().get("scenario");
  // The target only exists after the weather has loaded, so the browser's own hash jump is too early.
  useEffect(() => {
    if (scenario || location.hash === "#simulator") document.getElementById("simulator")?.scrollIntoView();
  }, [scenario]);
  return (
    <>
      <PageHead title={`Risk centre: ${place.name}`} aside={<LevelBadge level={risk.level} big />}>Official warnings come first. SKYGUARD estimates follow, with every number and threshold on show.</PageHead>
      <div className="space-y-5">
        <OfficialList place={place} timezone={b.timezone} />
        <Panel title="SKYGUARD estimates, next 72 hours" aside={<KindTag kind="derived" />}>
          <p className="mb-5 max-w-3xl text-ink-2">These levels compare the forecast with thresholds, most of them published by weather services. They have not been scientifically validated and they are not warnings.</p>
          <RiskHorizon risk={risk} f={f} />
          <div className="mt-6 border-t border-line">{risk.hazards.map((h, i) => <HazardCard key={h.id} h={h} f={f} open={i === 0} />)}</div>
        </Panel>
        <Checklist risk={risk} />
        <Simulator key={scenario ?? ""} b={b} base={risk} f={f} preset={scenario} />
        <Replay />
        <SourceLine b={b} f={f} />
      </div>
    </>
  );
}
