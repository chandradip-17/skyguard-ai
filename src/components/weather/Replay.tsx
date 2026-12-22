"use client";
import { useState } from "react";
import useSWR from "swr";
import { api, useFmt, useT } from "@/lib/hooks";
import type { Key } from "@/lib/i18n";
import { assess } from "@/lib/risk/engine";
import { REPLAY_EVENTS } from "@/lib/risk/events";
import { explain } from "@/lib/risk/explain";
import type { WeatherBundle } from "@/lib/weather/types";
import { Button, KindTag, LevelBadge, Panel, Segmented, Skeleton } from "../ui";
import { RiskHorizon } from "./RiskHorizon";

type Id = (typeof REPLAY_EVENTS)[number]["id"];

/** Runs the engine on what actually happened, as a public sanity check. */
export function Replay() {
  const t = useT();
  const [id, setId] = useState<Id | null>(null);
  const e = REPLAY_EVENTS.find((x) => x.id === id);
  const { data, error, mutate } = useSWR<WeatherBundle, Error>(e ? `/api/replay?event=${e.id}` : null, api, { revalidateOnFocus: false });
  const f = useFmt(data?.timezone);
  const risk = data && e ? assess(data, { from: Date.parse(e.from) }) : null;
  return (
    <Panel title="Replay a real disaster" aside={<KindTag kind="history" />}>
      <p className="mb-4 max-w-3xl text-ink-2">Would the engine have flagged it? These runs use ERA5, a reconstruction of past weather, instead of a forecast. It rates the cyclone and the floods as Extreme, but the UK heat and the Texas freeze only as Moderate: ERA5 smooths out peaks, and one worldwide limit understates heat and cold in places not built for them. Four events are a sanity check, not a validation study.</p>
      <Segmented label="Past event" value={id ?? ("" as Id)} onChange={setId} options={REPLAY_EVENTS.map((x) => ({ value: x.id, label: x.name }))} />
      {e && (
        <div className="mt-5">
          <p className="font-medium">{e.place}</p><p className="text-ink-2">{e.what}</p>
          {error ? <div className="mt-3 flex flex-wrap items-center gap-3"><p role="alert" className="text-ink-2">{error.message}</p><Button onClick={() => void mutate()}>Try again</Button></div> : !risk || !data ? <Skeleton className="mt-4 h-56" /> : (
            <>
              <div className="my-4 flex flex-wrap items-center gap-3"><LevelBadge level={risk.level} big /><p className="min-w-0 flex-1 basis-64">{t(`hazard.${risk.top.id}` as Key)}. {explain(risk.top, t, f)}</p></div>
              <RiskHorizon risk={risk} f={f} limit={6} />
              <p className="mt-3 text-sm text-ink-3">Source: {data.source.name}. {data.source.note}.</p>
            </>
          )}
        </div>
      )}
    </Panel>
  );
}
