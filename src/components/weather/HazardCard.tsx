"use client";
import { ChevronDown } from "lucide-react";
import type { Key } from "@/lib/i18n";
import { useT } from "@/lib/hooks";
import type { FactorReading, HazardAssessment } from "@/lib/risk/engine";
import { explain, factorValue, precautions } from "@/lib/risk/explain";
import { HAZARD_ICON, LEVEL_VAR } from "@/lib/risk/ui";
import { levelOf, LEVELS } from "@/lib/risk/engine";
import type { Fmt } from "@/lib/weather/units";
import { LevelBadge, Out } from "../ui";

/** Value against its three thresholds. The bar is the 0 to 100 score, so ticks sit at 25, 50 and 75. */
function Evidence({ r, f }: { r: FactorReading; f: Fmt }) {
  const t = useT();
  if (r.key === "storm") return <li className="text-sm text-ink-2">{r.value > 0 ? "A thunderstorm code (95, 96 or 99) appears in the forecast." : "No thunderstorm code (95, 96 or 99) appears in the forecast."}</li>;
  const none = r.key === "cycloneKm" && r.value >= r.zero;
  return (
    <li>
      <p className="flex flex-wrap items-baseline justify-between gap-x-3"><span className="font-medium">{r.label}</span><span className="tnum font-semibold">{none ? "None within 1,500 km" : factorValue(r, r.value, f)}</span></p>
      <div className="relative mt-2 h-2 rounded-full bg-raised" role="img" aria-label={`Score ${Math.round(r.score)} of 100. Moderate at ${factorValue(r, r.t[0], f)}, high at ${factorValue(r, r.t[1], f)}, extreme at ${factorValue(r, r.t[2], f)}.`}>
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${Math.max(1.5, r.score)}%`, backgroundColor: LEVEL_VAR[levelOf(r.score)] }} />
        {[25, 50, 75].map((x) => <span key={x} className="absolute -inset-y-1 w-0.5 bg-ink-2" style={{ left: `${x}%` }} />)}
      </div>
      <div aria-hidden className="tnum relative mt-1.5 h-9 text-xs text-ink-3">
        {r.t.map((v, i) => <span key={i} className="absolute -translate-x-1/2 text-center leading-tight" style={{ left: `${(i + 1) * 25}%` }}>{t(`level.${LEVELS[i + 1]}`)}<br />{factorValue(r, v, f)}</span>)}
      </div>
      <p className="mt-1 text-sm text-ink-3">{r.official ? "Published thresholds" : "App heuristic"}: <Out href={r.url}>{r.source}</Out>. {!none && `Peak at ${f.when(r.epoch)}.`}</p>
    </li>
  );
}

export function HazardCard({ h, f, open }: { h: HazardAssessment; f: Fmt; open?: boolean }) {
  const t = useT();
  const Icon = HAZARD_ICON[h.id];
  const name = t(`hazard.${h.id}` as Key);
  if (!h.available) {
    return <div className="flex items-center gap-4 border-b border-line py-4 text-ink-3"><Icon aria-hidden className="size-6 shrink-0" /><p><span className="font-medium text-ink-2">{name}</span><br /><span className="text-sm">Not assessed. The data this needs is not available, so no level is claimed.</span></p></div>;
  }
  const active = h.score >= 25;
  return (
    <details open={open} className="group border-b border-line">
      <summary className="flex cursor-pointer list-none items-center gap-4 py-4 [&::-webkit-details-marker]:hidden">
        <Icon aria-hidden className="size-6 shrink-0" style={{ color: active ? LEVEL_VAR[h.level] : "var(--color-ink-3)" }} />
        <span className="min-w-0 flex-1"><span className="block font-semibold">{name}</span><span className="block text-sm text-ink-2">{explain(h, t, f)}</span></span>
        <LevelBadge level={h.level} />
        <ChevronDown aria-hidden className="size-5 shrink-0 text-ink-3 transition-transform duration-150 group-open:rotate-180" />
      </summary>
      <div className="grid gap-x-10 gap-y-6 pb-6 pl-0 sm:pl-10 lg:grid-cols-2">
        <ul className="space-y-5">{h.factors.map((r) => <Evidence key={r.key} r={r} f={f} />)}</ul>
        <div>
          {active && <p className="mb-4 text-ink-2"><span className="text-ink-3">When: </span>{f.when(h.start)} to {f.when(h.end)}, worst around {f.when(h.peak)}</p>}
          <p className="font-medium">{t("ui.whatToDo")}</p>
          <ul className="mt-2 list-disc space-y-1.5 pl-5 text-ink-2 marker:text-cyan">{precautions(h, t).map((p) => <li key={p}>{p}</li>)}</ul>
        </div>
      </div>
    </details>
  );
}
