"use client";
import { ArrowRight, RotateCcw } from "lucide-react";
import { useMemo, useState } from "react";
import type { Key } from "@/lib/i18n";
import { useT } from "@/lib/hooks";
import { assess, type RiskReport } from "@/lib/risk/engine";
import { explain, precautions } from "@/lib/risk/explain";
import { HAZARD_ICON } from "@/lib/risk/ui";
import { NEUTRAL, PRESETS, simulate, type Scenario } from "@/lib/risk/simulate";
import type { WeatherBundle } from "@/lib/weather/types";
import type { Fmt } from "@/lib/weather/units";
import { Button, cx, KindTag, LevelBadge, Panel } from "../ui";
import { RiskHorizon } from "./RiskHorizon";
import { Gauge } from "./RiskSummary";

function Slider({ label, value, min, max, step, show, onChange }: { label: string; value: number; min: number; max: number; step: number; show: string; onChange: (v: number) => void }) {
  return (
    <label className="block">
      <span className="flex justify-between gap-3"><span>{label}</span><span className="tnum font-semibold">{show}</span></span>
      <input type="range" min={min} max={max} step={step} value={value} aria-valuetext={show} onChange={(e) => onChange(+e.target.value)} className="h-10 w-full accent-sky" />
    </label>
  );
}

export function Simulator({ b, base, f, preset }: { b: WeatherBundle; base: RiskReport; f: Fmt; preset?: string | null }) {
  const t = useT();
  const [s, setS] = useState<Scenario>(() => PRESETS.find((p) => p.id === preset)?.s ?? NEUTRAL);
  const active = JSON.stringify(s) !== JSON.stringify(NEUTRAL);
  const sim = useMemo(() => assess(simulate(b, s, base.from), { from: base.from }), [b, s, base.from]);
  const up = (p: Partial<Scenario>) => setS((x) => ({ ...x, ...p }));
  const changed = sim.hazards.filter((h) => { const was = base.hazards.find((x) => x.id === h.id)!; return h.available && h.level !== was.level; });
  const signed = (v: number, txt: string) => (v > 0 ? `+${txt}` : txt);
  const delta = (c: number) => { const v = f.num(f.tempUnit === "°F" ? c * 1.8 : c); return signed(c, `${v}${f.tempUnit}`); };
  const size = (c: number) => `${f.num(f.tempUnit === "°F" ? Math.abs(c) * 1.8 : Math.abs(c))} degrees`;
  const blurb: Record<string, string> = {
    cloudburst: `${f.rain(180)} of extra rain in a day`,
    cyclone: `A storm centre ${f.distance(120000)} away with violent wind`,
    heatwave: `${size(12)} hotter than forecast`,
    coldsnap: `${size(15)} colder with a stronger wind`,
  };
  return (
    <Panel id="simulator" className="scroll-mt-24" title="What-if simulator" aside={<KindTag kind="hypothetical" />}>
      <p className="mb-5 max-w-3xl text-ink-2">Change the forecast and see how the risk responds. The same engine and thresholds are used, so this shows how the estimate works. It is not a forecast.</p>
      <div className="mb-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {PRESETS.map((p) => {
          const on = JSON.stringify(p.s) === JSON.stringify(s);
          return <button key={p.id} type="button" aria-pressed={on} onClick={() => setS(p.s)} className={cx("rounded-2xl border p-3.5 text-left transition-colors duration-150", on ? "border-sky bg-raised" : "border-line hover:border-line-strong hover:bg-raised/50")}><span className="block font-semibold">{p.name}</span><span className="block text-sm text-ink-2">{blurb[p.id]}</span></button>;
        })}
      </div>
      <div className="grid gap-8 lg:grid-cols-2">
        <div className="space-y-2">
          <Slider label="Extra rain in 24 hours" value={s.rainAdd} min={0} max={350} step={10} show={signed(s.rainAdd, f.rain(s.rainAdd))} onChange={(rainAdd) => up({ rainAdd })} />
          <Slider label="Temperature change" value={s.tempDelta} min={-25} max={20} step={1} show={delta(s.tempDelta)} onChange={(tempDelta) => up({ tempDelta })} />
          <Slider label="Wind strength" value={s.windFactor} min={0.5} max={10} step={0.1} show={`${f.num(s.windFactor, 1)} times`} onChange={(windFactor) => up({ windFactor })} />
          <Slider label="Humidity change" value={s.humidityDelta} min={-40} max={40} step={5} show={`${signed(s.humidityDelta, f.num(s.humidityDelta))} points`} onChange={(humidityDelta) => up({ humidityDelta })} />
          <Slider label="Cyclone distance" value={s.cycloneKm ?? 1500} min={50} max={1500} step={50} show={s.cycloneKm === null ? "No storm" : f.distance(s.cycloneKm * 1000)} onChange={(v) => up({ cycloneKm: v >= 1500 ? null : v })} />
          <Button onClick={() => setS(NEUTRAL)} disabled={!active}><RotateCcw aria-hidden className="size-4" />Back to the real forecast</Button>
        </div>
        <div>
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 text-center">
            <div><p className="mb-1 text-sm text-ink-2">Real forecast</p><Gauge score={base.score} level={base.level} /><div className="mt-3"><LevelBadge level={base.level} /></div></div>
            <ArrowRight aria-hidden className="size-6 text-ink-3" />
            <div aria-live="polite"><p className="mb-1 text-sm text-ink-2">Hypothetical</p><Gauge score={sim.score} level={sim.level} /><div className="mt-3"><LevelBadge level={sim.level} /></div></div>
          </div>
          <div className="mt-5">
            {!active ? <p className="text-ink-2">Pick a scenario or move a slider to begin.</p> : changed.length ? (
              <><p className="font-medium">What changed</p><ul className="mt-2 space-y-2.5">{changed.map((h) => { const I = HAZARD_ICON[h.id]; return <li key={h.id} className="flex gap-3 text-ink-2"><I aria-hidden className="mt-0.5 size-5 shrink-0 text-ink-3" /><span><span className="font-medium text-ink">{t(`hazard.${h.id}` as Key)}, {t(`level.${base.hazards.find((x) => x.id === h.id)!.level}`).toLowerCase()} to {t(`level.${h.level}`).toLowerCase()}.</span> {explain(h, t, f)}</span></li>; })}</ul></>
            ) : <p className="text-ink-2">These changes are not enough to move any hazard to another level.</p>}
          </div>
        </div>
      </div>
      {active && (
        <div className="mt-7 border-t border-line pt-6">
          <p className="mb-3 flex items-center gap-2 font-medium">Hypothetical risk timeline <KindTag kind="hypothetical" /></p>
          <RiskHorizon risk={sim} f={f} limit={6} />
          {sim.score >= 50 && <div className="mt-5"><p className="font-medium">If this really were forecast</p><ul className="mt-2 list-disc space-y-1 pl-5 text-ink-2 marker:text-cyan">{precautions(sim.top, t).map((p) => <li key={p}>{p}</li>)}</ul></div>}
        </div>
      )}
    </Panel>
  );
}
