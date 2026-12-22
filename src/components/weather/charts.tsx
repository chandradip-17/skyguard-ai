"use client";
import { useState, type ReactNode } from "react";
import { Area, Bar, CartesianGrid, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Hour } from "@/lib/weather/types";
import type { Fmt } from "@/lib/weather/units";
import { Segmented } from "../ui";

export const AXIS = { stroke: "var(--color-line)", tick: { fill: "var(--color-ink-3)", fontSize: 12 }, tickLine: false, axisLine: false } as const;

export function Tip({ title, rows }: { title: string; rows: { color?: string; label: string; value: string }[] }) {
  return (
    <div className="rounded-control border border-line-strong bg-surface px-3 py-2 text-sm shadow-xl shadow-black/50">
      <p className="mb-1 text-ink-2">{title}</p>
      {rows.map((r) => (
        <p key={r.label} className="flex items-center gap-2">{r.color && <span aria-hidden className="h-0.5 w-3 rounded-full" style={{ backgroundColor: r.color }} />}<span className="font-semibold">{r.value}</span><span className="text-ink-2">{r.label}</span></p>
      ))}
    </div>
  );
}

export function DataTable({ caption, head, rows }: { caption: string; head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="max-h-96 overflow-auto rounded-control border border-line" tabIndex={0} role="region" aria-label={caption}>
      <table className="tnum w-full text-left text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 bg-raised"><tr>{head.map((h) => <th key={h} scope="col" className="whitespace-nowrap px-3 py-2.5 font-medium text-ink-2">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-line">{r.map((c, j) => (j === 0 ? <th key={j} scope="row" className="whitespace-nowrap px-3 py-2 font-normal text-ink-2">{c}</th> : <td key={j} className="whitespace-nowrap px-3 py-2">{c}</td>))}</tr>)}</tbody>
      </table>
    </div>
  );
}

/** Any chart with a switch to the same data as a table. */
export function ChartOrTable({ title, chart, table, note }: { title: string; chart: ReactNode; table: ReactNode; note?: ReactNode }) {
  const [view, setView] = useState<"chart" | "table">("chart");
  return (
    <figure className="min-w-0">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <figcaption className="font-medium">{title}</figcaption>
        <Segmented label={`${title}: view`} value={view} onChange={setView} options={[{ value: "chart", label: "Chart" }, { value: "table", label: "Table" }]} />
      </div>
      {view === "chart" ? chart : table}
      {note && <p className="mt-2 text-sm text-ink-3">{note}</p>}
    </figure>
  );
}

type Metric = "temp" | "rain" | "wind";

export function HourlyChart({ hours, f, metric, height = 230 }: { hours: Hour[]; f: Fmt; metric: Metric; height?: number }) {
  const data = hours.map((h) => ({ e: h.epoch, temp: +f.tempExact(h.temp).toFixed(1), feels: +f.tempExact(h.feels).toFixed(1), rain: +f.rainValue(h.precip).toFixed(2), prob: h.precipProb, wind: +f.windValue(h.wind).toFixed(1), gust: +f.windValue(h.gust).toFixed(1) }));
  const step = hours.length > 60 ? 24 : hours.length > 30 ? 12 : 4;
  const ticks = hours.filter((h) => f.hourOfDay(h.epoch) % step === 0).map((h) => h.epoch);
  const [a, b] = metric === "temp" ? (["temp", "feels"] as const) : (["wind", "gust"] as const);
  const [ca, cb] = metric === "temp" ? ["var(--color-series-2)", "var(--color-series-4)"] : ["var(--color-series-3)", "var(--color-series-1)"];
  const unit = metric === "temp" ? f.tempUnit : metric === "rain" ? f.rainUnit : f.windUnit;
  const names = { temp: "Temperature", feels: "Feels like", wind: "Wind", gust: "Gusts" };
  const top = Math.max(...data.map((d) => d.rain));
  return (
    <div>
      {metric !== "rain" && <ul className="mb-2 flex gap-4 text-sm text-ink-2">{[[a, ca], [b, cb]].map(([k, c]) => <li key={k} className="flex items-center gap-2"><span aria-hidden className="h-0.5 w-4 rounded-full" style={{ backgroundColor: c }} />{names[k as keyof typeof names]}, {unit}</li>)}</ul>}
      {metric === "rain" && <p className="mb-2 text-sm text-ink-2">Rain per hour, {unit}</p>}
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, left: -14, bottom: 0 }} accessibilityLayer>
            <CartesianGrid vertical={false} stroke="var(--color-line)" />
            <XAxis dataKey="e" type="number" domain={["dataMin", "dataMax"]} ticks={ticks} tickFormatter={(e: number) => (step >= 12 && f.hourOfDay(e) === 0 ? f.weekday(e) : f.hour(e))} {...AXIS} />
            <YAxis width={48} {...AXIS} tickCount={height < 160 ? 3 : 5} domain={metric === "temp" ? [(v: number) => Math.floor(v - 1), (v: number) => Math.ceil(v + 1)] : metric === "rain" ? [0, Math.max(top * 1.15, f.rainUnit === "in" ? 0.1 : 2)] : [0, "auto"]} tickFormatter={(v: number) => f.num(v, metric === "rain" ? 1 : 0)} />
            <Tooltip cursor={{ stroke: "var(--color-ink-3)", strokeWidth: 1 }} isAnimationActive={false} content={({ active, payload }) => {
              const d = active && (payload?.[0]?.payload as (typeof data)[number] | undefined);
              if (!d) return null;
              return <Tip title={f.when(d.e)} rows={metric === "rain" ? [{ color: "var(--color-series-1)", label: "rain", value: `${f.num(d.rain, 2)} ${unit}` }, ...(d.prob === null ? [] : [{ label: "chance", value: `${d.prob}%` }])] : [{ color: ca, label: names[a].toLowerCase(), value: `${f.num(d[a])} ${unit}` }, { color: cb, label: names[b].toLowerCase(), value: `${f.num(d[b])} ${unit}` }]} />;
            }} />
            {metric === "rain" ? <Bar dataKey="rain" fill="var(--color-series-1)" radius={[4, 4, 0, 0]} maxBarSize={18} isAnimationActive={false} /> : (
              <>
                <Area dataKey={a} type="monotone" stroke={ca} strokeWidth={2} fill={ca} fillOpacity={0.1} dot={false} activeDot={{ r: 4, stroke: "var(--color-surface)", strokeWidth: 2 }} baseValue="dataMin" isAnimationActive={false} />
                <Line dataKey={b} type="monotone" stroke={cb} strokeWidth={2} dot={false} activeDot={{ r: 4, stroke: "var(--color-surface)", strokeWidth: 2 }} isAnimationActive={false} />
              </>
            )}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
