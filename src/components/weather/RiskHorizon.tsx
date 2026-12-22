"use client";
import { useRef, useState } from "react";
import type { Key } from "@/lib/i18n";
import { useT } from "@/lib/hooks";
import { levelOf, LEVELS, type Level, type RiskReport } from "@/lib/risk/engine";
import { HAZARD_ICON, LEVEL_VAR } from "@/lib/risk/ui";
import type { Fmt } from "@/lib/weather/units";

const FILL: Record<Level, string> = {
  LOW: "color-mix(in srgb, var(--color-ink-3) 22%, transparent)",
  MODERATE: "var(--color-moderate)",
  HIGH: "var(--color-high)",
  EXTREME: "var(--color-extreme)",
};
/** Height carries severity as well as colour, so the strip still reads in greyscale. */
const HEIGHT: Record<Level, string> = { LOW: "18%", MODERATE: "48%", HIGH: "76%", EXTREME: "100%" };

/** Every hazard, hour by hour, on one time axis. The signature view of the app. */
export function RiskHorizon({ risk, f, limit }: { risk: RiskReport; f: Fmt; limit?: number }) {
  const t = useT();
  const ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<number | null>(null);
  const n = risk.timeline.length;
  const rows = risk.hazards.filter((h) => h.available).slice(0, limit);
  const missing = risk.hazards.filter((h) => !h.available);
  if (!n) return null;
  const cur = at === null ? null : risk.timeline[at];

  const runs = (id: (typeof rows)[number]["id"]) => {
    const out: { from: number; to: number; level: Level }[] = [];
    risk.timeline.forEach((p, i) => {
      const level = levelOf(p.scores[id]);
      const last = out.at(-1);
      if (last?.level === level) last.to = i + 1;
      else out.push({ from: i, to: i + 1, level });
    });
    return out;
  };
  const move = (x: number) => {
    const r = ref.current!.getBoundingClientRect();
    setAt(Math.max(0, Math.min(n - 1, Math.floor(((x - r.left) / r.width) * n))));
  };
  const days = risk.timeline.map((p, i) => ({ i, e: p.epoch })).filter(({ i, e }) => i === 0 || f.hourOfDay(e) === 0);
  const worstNow = cur && rows.reduce((a, b) => (cur.scores[b.id] > cur.scores[a.id] ? b : a));

  return (
    <div>
      <div className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)] gap-x-3 sm:grid-cols-[minmax(0,13rem)_minmax(0,1fr)]">
        <div>
          {rows.map((h) => {
            const Icon = HAZARD_ICON[h.id];
            return <div key={h.id} className="flex h-9 items-center gap-2 text-sm text-ink-2"><Icon aria-hidden className="size-4 shrink-0 text-ink-3" /><span className="truncate" title={t(`hazard.${h.id}` as Key)}>{t(`hazard.${h.id}` as Key)}</span></div>;
          })}
        </div>
        <div ref={ref} role="slider" tabIndex={0} aria-label="Hour on the risk timeline" aria-valuemin={0} aria-valuemax={n - 1} aria-valuenow={at ?? 0}
          aria-valuetext={cur && worstNow ? `${f.when(cur.epoch)}: highest is ${t(`hazard.${worstNow.id}` as Key)}, ${t(`level.${levelOf(cur.scores[worstNow.id])}`)}` : "Use the arrow keys to read each hour"}
          className="relative touch-pan-y rounded-lg" onPointerMove={(e) => move(e.clientX)} onPointerDown={(e) => move(e.clientX)} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
          onKeyDown={(e) => {
            const d = { ArrowRight: 1, ArrowLeft: -1, PageDown: 12, PageUp: -12 }[e.key];
            if (d) { e.preventDefault(); setAt((a) => Math.max(0, Math.min(n - 1, a === null ? 0 : a + d))); }
          }}>
          {days.slice(1).map(({ i }) => <span key={i} aria-hidden className="absolute inset-y-0 w-px bg-line-strong" style={{ left: `${(i / n) * 100}%` }} />)}
          {rows.map((h) => (
            <div key={h.id} className="relative h-9 border-b border-line">
              {runs(h.id).map((r) => (
                <span key={r.from} aria-hidden className="absolute bottom-0 rounded-t-[4px]" style={{ left: `${(r.from / n) * 100}%`, right: `calc(${100 - (r.to / n) * 100}% + 1px)`, height: HEIGHT[r.level], backgroundColor: FILL[r.level] }} />
              ))}
            </div>
          ))}
          {at !== null && <span aria-hidden className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-cyan" style={{ left: `${((at + 0.5) / n) * 100}%` }} />}
        </div>
        <span />
        <div aria-hidden className="relative mt-1.5 h-5 text-xs text-ink-3">
          {days.filter(({ i }) => i === 0 || i > 7).map(({ i, e }) => i / n < 0.94 && <span key={i} className="absolute whitespace-nowrap" style={{ left: `${(i / n) * 100}%` }}>{i === 0 ? "Now" : f.weekday(e)}</span>)}
        </div>
      </div>
      <div className="mt-3 flex min-h-12 flex-wrap items-center justify-between gap-x-6 gap-y-2 text-sm">
        <p className="text-ink-2">
          {cur ? (<><span className="font-medium text-ink">{f.when(cur.epoch)}</span>{": "}{rows.filter((h) => cur.scores[h.id] >= 25).map((h) => `${t(`hazard.${h.id}` as Key)} ${t(`level.${levelOf(cur.scores[h.id])}`).toLowerCase()}`).join(", ") || "all hazards low"}</>)
            : "Point at the timeline, or focus it and use the arrow keys, to read any hour."}
        </p>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-ink-2">
          {LEVELS.map((l) => <li key={l} className="flex items-center gap-1.5"><span aria-hidden className="flex h-3.5 w-2.5 items-end"><span className="w-full rounded-t-[2px]" style={{ height: HEIGHT[l], backgroundColor: l === "LOW" ? "var(--color-ink-3)" : LEVEL_VAR[l] }} /></span>{t(`level.${l}`)}</li>)}
        </ul>
      </div>
      {missing.length > 0 && <p className="mt-1 text-sm text-ink-3">Not assessed because the data is missing: {missing.map((h) => t(`hazard.${h.id}` as Key).toLowerCase()).join(", ")}.</p>}
    </div>
  );
}
