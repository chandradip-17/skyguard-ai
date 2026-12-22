"use client";
import { RotateCw, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { LocationSearch } from "@/components/shell/LocationSearch";
import { Button, KindTag, LevelBadge, PageHead, Panel, Segmented, Skeleton } from "@/components/ui";
import { AXIS, ChartOrTable, DataTable, Tip } from "@/components/weather/charts";
import { Glyph } from "@/components/weather/Glyph";
import { KOLKATA } from "@/lib/demo";
import { useFmt, useT, useWeather } from "@/lib/hooks";
import { localeOf, type Key } from "@/lib/i18n";
import { useStore } from "@/lib/store";
import { aqiBand, condition } from "@/lib/weather/codes";
import type { Day, Place } from "@/lib/weather/types";
import { formatter } from "@/lib/weather/units";

const DEFAULTS: Place[] = [
  { id: "2643743", name: "London", admin: "England", country: "United Kingdom", countryCode: "GB", lat: 51.50853, lon: -0.12574 },
  { id: "1850147", name: "Tokyo", admin: "Tokyo", country: "Japan", countryCode: "JP", lat: 35.6895, lon: 139.69171 },
  KOLKATA,
];
/** The slot fixes the colour, so removing one city never recolours the others. */
interface Slot { place: Place; slot: number }
type Metric = "high" | "low" | "rain" | "prob" | "wind";
const METRICS: { value: Metric; label: string }[] = [{ value: "high", label: "Highs" }, { value: "low", label: "Lows" }, { value: "rain", label: "Rain" }, { value: "prob", label: "Rain chance" }, { value: "wind", label: "Gusts" }];

export function Compare() {
  const t = useT();
  const f = useFmt();
  const { lang, units } = useStore();
  const [slots, setSlots] = useState<Slot[]>(() => {
    const { place, favorites } = useStore.getState();
    const list = [place, ...favorites, ...DEFAULTS].filter((p, i, a): p is Place => !!p && a.findIndex((x) => x?.id === p.id) === i);
    return list.slice(0, Math.max(2, Math.min(3, 1 + favorites.length))).map((place, slot) => ({ place, slot }));
  });
  const [metric, setMetric] = useState<Metric>("high");
  const at = (i: number) => slots.find((s) => s.slot === i)?.place ?? null;
  const w = [useWeather(at(0)), useWeather(at(1)), useWeather(at(2)), useWeather(at(3))];
  const free = [0, 1, 2, 3].find((i) => !at(i));
  const add = (place: Place) => { if (free !== undefined && !slots.some((s) => s.place.id === place.id)) setSlots([...slots, { place, slot: free }]); };

  const color = (s: number) => `var(--color-series-${s + 1})`;
  const value = (d: Day) => ({ high: f.tempExact(d.tmax), low: f.tempExact(d.tmin), rain: f.rainValue(d.precip), prob: d.precipProb, wind: f.windValue(d.gustMax) })[metric];
  const unit = { high: f.tempUnit, low: f.tempUnit, rain: f.rainUnit, prob: "%", wind: f.windUnit }[metric];
  const show = (v: number | null | undefined) => (v === null || v === undefined ? "No data" : `${f.num(v, metric === "rain" ? 1 : 0)} ${unit}`);
  const ready = slots.filter((s) => w[s.slot].bundle);
  // Day 1 is today in each city's own time zone.
  const data = Array.from({ length: 7 }, (_, i) => ({ i, ...Object.fromEntries(ready.map((s) => { const d = w[s.slot].bundle!.days[i]; const v = d && value(d); return [`s${s.slot}`, v === null || v === undefined ? null : +v.toFixed(2)]; })) })) as ({ i: number } & Record<string, number | null>)[];
  const first = ready[0] && w[ready[0].slot].bundle!;
  const dayName = (i: number) => (i === 0 ? t("ui.today") : first ? formatter(units, localeOf(lang), first.timezone).weekday(first.days[i]?.epoch ?? 0) : "");

  const cell = (s: Slot, make: (b: NonNullable<(typeof w)[0]["bundle"]>, fmt: ReturnType<typeof formatter>) => ReactNode) => {
    const { bundle, error, retry } = w[s.slot];
    return bundle ? make(bundle, formatter(units, localeOf(lang), bundle.timezone)) : error ? <button type="button" onClick={retry} className="flex items-center gap-1.5 text-moderate"><RotateCw aria-hidden className="size-4" />Retry</button> : <Skeleton className="h-5 w-20 rounded-md" />;
  };
  const rows: [string, (s: Slot) => ReactNode][] = [
    ["Now", (s) => cell(s, (b, x) => b.current && <span className="flex items-center gap-3"><Glyph code={b.current.code} isDay={b.current.isDay} className="size-10" /><span><span className="block text-2xl font-semibold leading-tight">{x.temp(b.current.temp)}</span><span className="text-sm text-ink-2">{t(`cond.${condition(b.current.code)}`)}</span></span></span>)],
    ["Local time", (s) => cell(s, (b, x) => x.time(b.fetchedAt))],
    [t("ui.feels"), (s) => cell(s, (b, x) => b.current && x.temp(b.current.feels))],
    ["Rain chance today", (s) => cell(s, (b) => (b.days[0]?.precipProb === null || !b.days[0] ? "No data" : `${b.days[0].precipProb}%`))],
    [t("ui.wind"), (s) => cell(s, (b, x) => b.current && x.wind(b.current.wind))],
    [t("ui.humidity"), (s) => cell(s, (b) => b.current && `${Math.round(b.current.rh)}%`)],
    [t("ui.aqi"), (s) => cell(s, (b) => (b.air?.usAqi == null ? "No data" : `${Math.round(b.air.usAqi)}, ${aqiBand(b.air.usAqi).toLowerCase()}`))],
    ["Main risk, 72 hours", (s) => cell(s, () => { const r = w[s.slot].risk; return r && <span className="flex flex-col items-start gap-1.5"><LevelBadge level={r.level} />{r.score >= 25 && <span className="text-sm text-ink-2">{t(`hazard.${r.top.id}` as Key)}</span>}</span>; })],
  ];

  return (
    <>
      <PageHead title="Compare cities">Up to four places side by side, each in its own local time.</PageHead>
      <div className="space-y-5">
        <div className="relative z-10 max-w-md">{free !== undefined ? <LocationSearch onPick={add} placeholder="Add a city" /> : <p className="flex min-h-11 items-center text-ink-2">Four cities is the limit. Remove one to add another.</p>}</div>
        <Panel title="Right now" aside={<KindTag kind="analysis" />}>
          <div className="-mx-5 overflow-x-auto px-5 sm:-mx-6 sm:px-6" tabIndex={0} role="region" aria-label="City comparison">
            <table className="tnum w-full min-w-max text-left">
              <thead><tr><td className="w-32 min-w-28 max-w-36" />{slots.map((s) => (
                <th key={s.slot} scope="col" className="min-w-40 pb-3 pr-4 align-top font-semibold">
                  <span className="flex items-start justify-between gap-2"><span><span className="flex items-center gap-2"><span aria-hidden className="h-1 w-4 rounded-full" style={{ backgroundColor: color(s.slot) }} />{s.place.name}</span><span className="block text-sm font-normal text-ink-3">{s.place.country}</span></span>
                    {slots.length > 1 && <button type="button" aria-label={`Remove ${s.place.name}`} onClick={() => setSlots(slots.filter((x) => x !== s))} className="grid size-8 place-items-center rounded-lg text-ink-3 hover:bg-raised hover:text-ink"><X className="size-4" /></button>}</span>
                </th>))}</tr></thead>
              <tbody>{rows.map(([name, make]) => <tr key={name} className="border-t border-line"><th scope="row" className="min-w-28 max-w-36 py-3 pr-4 text-sm font-normal text-ink-3">{name}</th>{slots.map((s) => <td key={s.slot} className="py-3 pr-4 align-middle">{make(s)}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </Panel>
        <Panel title="The next 7 days" aside={<KindTag kind="forecast" />}>
          <Segmented className="mb-5" label="Measure" value={metric} onChange={setMetric} options={METRICS} />
          {!ready.length ? <Skeleton className="h-72" /> : (
            <ChartOrTable title={`${METRICS.find((m) => m.value === metric)!.label}, ${unit}`} note="Days start at midnight in each city, so the lines do not cover exactly the same hours."
              table={<DataTable caption={`7-day ${metric} by city`} head={["Day", ...ready.map((s) => s.place.name)]} rows={data.map((d) => [dayName(d.i), ...ready.map((s) => show(d[`s${s.slot}`]))])} />}
              chart={<>
                <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-2">{ready.map((s) => <li key={s.slot} className="flex items-center gap-2"><span aria-hidden className="h-0.5 w-4 rounded-full" style={{ backgroundColor: color(s.slot) }} />{s.place.name}</li>)}</ul>
                <div className="h-72"><ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data} margin={{ top: 8, right: 12, left: -14, bottom: 0 }} accessibilityLayer>
                    <CartesianGrid vertical={false} stroke="var(--color-line)" />
                    <XAxis dataKey="i" tickFormatter={dayName} {...AXIS} />
                    <YAxis width={48} {...AXIS} domain={metric === "high" || metric === "low" ? ["auto", "auto"] : metric === "prob" ? [0, 100] : [0, "auto"]} tickFormatter={(v: number) => f.num(v, metric === "rain" && f.rainUnit === "in" ? 1 : 0)} />
                    <Tooltip cursor={{ stroke: "var(--color-ink-3)", strokeWidth: 1 }} isAnimationActive={false} content={({ active, payload }) => { const d = active && (payload?.[0]?.payload as (typeof data)[number] | undefined); return d ? <Tip title={dayName(d.i)} rows={ready.map((s) => ({ color: color(s.slot), label: s.place.name, value: show(d[`s${s.slot}`]) }))} /> : null; }} />
                    {ready.map((s) => <Line key={s.slot} dataKey={`s${s.slot}`} type="monotone" stroke={color(s.slot)} strokeWidth={2} dot={{ r: 4, fill: color(s.slot), stroke: "var(--color-surface)", strokeWidth: 2 }} activeDot={{ r: 5, stroke: "var(--color-surface)", strokeWidth: 2 }} isAnimationActive={false} />)}
                  </LineChart>
                </ResponsiveContainer></div></>} />
          )}
        </Panel>
        {slots.length === 1 && <Button onClick={() => add(DEFAULTS.find((d) => d.id !== slots[0].place.id)!)}>Add an example city</Button>}
      </div>
    </>
  );
}
