"use client";
import { Droplets } from "lucide-react";
import { useT } from "@/lib/hooks";
import { condition } from "@/lib/weather/codes";
import type { Day } from "@/lib/weather/types";
import type { Fmt } from "@/lib/weather/units";
import { Glyph } from "./Glyph";

/** Seven days on one shared temperature scale, so warm and cold days compare at a glance. */
export function DayList({ days, f }: { days: Day[]; f: Fmt }) {
  const t = useT();
  const lo = Math.min(...days.map((d) => d.tmin));
  const span = Math.max(1, Math.max(...days.map((d) => d.tmax)) - lo);
  return (
    <ul className="@container divide-y divide-line">
      {days.map((d, i) => (
        <li key={d.epoch} className="grid grid-cols-[3.25rem_2rem_3.4rem_minmax(0,1fr)] items-center gap-3 py-2.5 @xl:grid-cols-[4rem_2rem_minmax(0,8rem)_4rem_minmax(0,1fr)]">
          <span className="truncate font-medium">{i === 0 ? t("ui.today") : f.weekday(d.epoch)}</span>
          <Glyph code={d.code} />
          <span className="sr-only text-sm text-ink-2 @xl:not-sr-only @xl:truncate">{t(`cond.${condition(d.code)}`)}</span>
          <span className="tnum flex items-center gap-1 text-sm text-ink-2"><Droplets aria-hidden className="size-3.5 text-series-1" /><span className="sr-only">{t("ui.rainChance")}</span>{d.precipProb === null ? "n/a" : `${f.num(d.precipProb)}%`}</span>
          <span className="tnum flex items-center gap-2 text-sm">
            <span className="w-9 text-right text-ink-2">{f.deg(d.tmin)}</span>
            <span aria-hidden className="relative h-1.5 min-w-8 flex-1 rounded-full bg-raised"><span className="absolute inset-y-0 rounded-full bg-series-2" style={{ left: `${((d.tmin - lo) / span) * 100}%`, right: `${100 - ((d.tmax - lo) / span) * 100}%` }} /></span>
            <span className="w-9 font-medium">{f.deg(d.tmax)}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}
