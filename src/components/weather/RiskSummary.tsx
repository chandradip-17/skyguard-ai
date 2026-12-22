"use client";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import type { Key } from "@/lib/i18n";
import { useT } from "@/lib/hooks";
import type { RiskReport } from "@/lib/risk/engine";
import { explain, precautions } from "@/lib/risk/explain";
import { HAZARD_ICON, LEVEL_VAR } from "@/lib/risk/ui";
import type { Fmt } from "@/lib/weather/units";
import { btn, KindTag, LevelBadge } from "../ui";

/** Semicircular gauge. The four bands are the four levels. */
export function Gauge({ score, level }: { score: number; level: RiskReport["level"] }) {
  const t = useT();
  const R = 80;
  const pt = (s: number, r = R) => { const a = Math.PI * (1 - s / 100); return `${(100 + Math.cos(a) * r).toFixed(1)} ${(96 - Math.sin(a) * r).toFixed(1)}`; };
  const bands = ["LOW", "MODERATE", "HIGH", "EXTREME"] as const;
  return (
    <div className="relative mx-auto w-full max-w-60">
      <svg viewBox="0 0 200 106" role="img" aria-label={`Risk score ${score} of 100, ${t(`level.${level}`)}`} className="w-full">
        {bands.map((b, i) => <path key={b} d={`M${pt(i * 25 + 1)} A${R} ${R} 0 0 1 ${pt(i * 25 + 24)}`} fill="none" strokeWidth="12" strokeLinecap="butt" stroke={LEVEL_VAR[b]} opacity={b === level ? 1 : 0.24} />)}
        <g className="transition-transform duration-500" style={{ transformOrigin: "100px 96px", transform: `rotate(${(score / 100) * 180}deg)` }}><path d="M29 96 L41 91.500 L41 100.500Z" fill="var(--color-ink)" /></g>
      </svg>
      <p aria-hidden className="absolute inset-x-0 bottom-0 text-center font-display text-4xl font-semibold leading-none">{score}</p>
    </div>
  );
}

export function RiskSummary({ risk, f }: { risk: RiskReport; f: Fmt }) {
  const t = useT();
  const h = risk.top;
  const Icon = HAZARD_ICON[h.id];
  const calm = risk.level === "LOW";
  return (
    <section aria-label={t("ui.risk")} className="glass flex flex-col p-5 sm:p-6">
      <header className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">{t("ui.risk")}</h2><KindTag kind="derived" /></header>
      <Gauge score={risk.score} level={risk.level} />
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2"><LevelBadge level={risk.level} big />{!calm && <span className="flex items-center gap-1.5 font-medium"><Icon aria-hidden className="size-5 text-ink-2" />{t(`hazard.${h.id}` as Key)}</span>}</div>
      <p className="mt-3 text-ink-2">{calm ? t("chat.noRisk") : explain(h, t, f)}</p>
      {!calm && <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-2 marker:text-cyan">{precautions(h, t).map((p) => <li key={p}>{p}</li>)}</ul>}
      <div className="mt-auto pt-5"><Link href="/alerts" className={btn()}>{t("ui.evidence")}<ArrowRight aria-hidden className="size-4" /></Link></div>
    </section>
  );
}
