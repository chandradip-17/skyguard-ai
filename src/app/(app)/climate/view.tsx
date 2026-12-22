"use client";
import { useState, type ReactNode } from "react";
import { Bar, BarChart, CartesianGrid, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import useSWR from "swr";
import { ErrorState, KindTag, Out, PageHead, Panel, Segmented, Skeleton } from "@/components/ui";
import { AXIS, ChartOrTable, DataTable, Tip } from "@/components/weather/charts";
import { api, useFmt } from "@/lib/hooks";
import { localeOf } from "@/lib/i18n";
import type { ClimateSummary } from "@/lib/server/climate";
import { useStore } from "@/lib/store";
import type { Place } from "@/lib/weather/types";

export function Climate() {
  const place = useStore((s) => s.place);
  return place ? <Body key={place.id} place={place} /> : <Skeleton className="h-96" />;
}

const Plot = ({ h = "h-64", children }: { h?: string; children: ReactNode }) => <div className={h}><ResponsiveContainer width="100%" height="100%">{children as React.ReactElement}</ResponsiveContainer></div>;
const cursor = { fill: "var(--color-raised)", opacity: 0.6 };

function Body({ place }: { place: Place }) {
  const { data: c, error, mutate } = useSWR<ClimateSummary, Error>(`/api/climate?lat=${place.lat.toFixed(2)}&lon=${place.lon.toFixed(2)}`, api, { revalidateOnFocus: false, revalidateIfStale: false });
  const f = useFmt();
  const lang = useStore((s) => s.lang);
  const [extreme, setExtreme] = useState<"hotDays" | "wetDays" | "maxDayRain">("hotDays");
  const head = <PageHead title={`Climate of ${place.name}`} aside={<KindTag kind="history" />}>How the weather here has changed, from past data rather than forecasts.</PageHead>;
  if (error) return <>{head}<ErrorState message={error.message} retry={() => void mutate()} /></>;
  if (!c) return <>{head}<p role="status" className="mb-4 text-ink-2">Reading over 40 years of daily data. The first load for a place can take several seconds.</p><Skeleton className="h-80" /><Skeleton className="mt-5 h-80" /></>;

  const imp = f.tempUnit === "°F";
  const dT = (v: number) => (imp ? v * 1.8 : v);
  const signed = (v: number, d = 1) => `${v > 0 ? "+" : ""}${f.num(v, d)}`;
  const month = (m: number, style: "short" | "long" = "short") => new Intl.DateTimeFormat(localeOf(lang), { month: style, timeZone: "UTC" }).format(Date.UTC(2020, m, 1));
  const y = c.years;
  const by = (k: "mean" | "rain" | "maxDayRain", dir = 1) => y.reduce((a, b) => (dir * b[k] > dir * a[k] ? b : a));
  const hottest = by("mean");
  const wettest = by("rain");
  const driest = by("rain", -1);
  const burst = by("maxDayRain");
  const clear = Math.abs(c.trend.perDecade) > c.trend.ci;
  const last = y.find((r) => r.year === c.lastYear);
  const wetMonth = c.months.reduce((a, b) => (b.normalRain > a.normalRain ? b : a));
  const hotMonth = c.months.reduce((a, b) => (b.normalMean > a.normalMean ? b : a));
  const base = `${c.baseline.from} to ${c.baseline.to}`;
  const EX = {
    hotDays: { label: "Hot days", title: `Days hotter than ${f.temp(c.baseline.hotThreshold)}`, note: `That limit is the hottest 5% of days in ${base}, about 18 days a year.`, unit: "days", v: (r: (typeof y)[number]) => r.hotDays },
    wetDays: { label: "Very wet days", title: `Days with more than ${f.rain(c.baseline.wetThreshold)} of rain`, note: `That limit is the wettest 5% of rainy days in ${base}.`, unit: "days", v: (r: (typeof y)[number]) => r.wetDays },
    maxDayRain: { label: "Wettest day", title: `Most rain in one day, ${f.rainUnit}`, note: "The single wettest day of each year.", unit: f.rainUnit, v: (r: (typeof y)[number]) => f.rainValue(r.maxDayRain) },
  }[extreme];
  const years = y.map((r) => ({ year: r.year, an: +dT(r.anomaly).toFixed(2), mean: r.mean, ex: +EX.v(r).toFixed(1) }));
  const months = c.months.map((m) => ({ m: m.month, n: +f.rainValue(m.normalRain).toFixed(2), l: +f.rainValue(m.lastRain).toFixed(2), nt: m.normalMean, lt: m.lastMean }));
  const rainD = f.rainUnit === "in" ? 1 : 0;

  return (
    <>
      {head}
      <div className="space-y-5">
        <Panel>
          <p className="font-display text-2xl font-semibold sm:text-3xl">{clear ? `${place.name} has been ${c.trend.perDecade > 0 ? "warming" : "cooling"} by about ${f.num(Math.abs(dT(c.trend.perDecade)), 2)}${f.tempUnit} a decade.` : `No clear temperature trend stands out in this data for ${place.name}.`}</p>
          <p className="mt-2 max-w-3xl text-ink-2">The fitted change from {y[0].year} to {c.lastYear} is {signed(dT(c.trend.perDecade), 2)}{f.tempUnit} a decade, give or take {f.num(dT(c.trend.ci), 2)}. {last && `In ${c.lastYear} the average was ${f.num(f.tempExact(last.mean), 1)}${f.tempUnit}, ${signed(dT(last.anomaly))} against the ${base} normal.`}</p>
          <dl className="mt-6 grid gap-x-6 gap-y-5 border-t border-line pt-5 sm:grid-cols-2 lg:grid-cols-4">
            {[["Warmest year", hottest.year, `${f.num(f.tempExact(hottest.mean), 1)}${f.tempUnit} on average`], ["Wettest year", wettest.year, `${f.rain(wettest.rain)} of rain`], ["Driest year", driest.year, `${f.rain(driest.rain)} of rain`], ["Wettest single day", burst.year, `${f.rain(burst.maxDayRain)} in one day`]].map(([k, v, s]) => <div key={k}><dt className="text-sm text-ink-3">{k}</dt><dd><span className="block text-2xl font-semibold">{v}</span><span className="text-sm text-ink-2">{s}</span></dd></div>)}
          </dl>
        </Panel>

        <Panel>
          <ChartOrTable title={`Yearly temperature against the ${base} normal, ${f.tempUnit}`} note={`Red bars are warmer than normal and blue bars are cooler. The normal is ${f.num(f.tempExact(c.baseline.mean), 1)}${f.tempUnit}.`}
            table={<DataTable caption="Yearly mean temperature" head={["Year", "Average", "Difference"]} rows={[...years].reverse().map((r) => [r.year, `${f.num(f.tempExact(r.mean), 1)}${f.tempUnit}`, signed(r.an)])} />}
            chart={<Plot h="h-72"><BarChart data={years} margin={{ top: 8, right: 8, left: -14, bottom: 0 }} barCategoryGap={2} accessibilityLayer>
              <CartesianGrid vertical={false} stroke="var(--color-line)" /><XAxis dataKey="year" interval="preserveStartEnd" minTickGap={28} {...AXIS} /><YAxis width={48} {...AXIS} tickFormatter={(v: number) => signed(v)} />
              <ReferenceLine y={0} stroke="var(--color-ink-3)" />
              <Tooltip cursor={cursor} isAnimationActive={false} content={({ active, payload }) => { const d = active && (payload?.[0]?.payload as (typeof years)[number] | undefined); return d ? <Tip title={String(d.year)} rows={[{ label: "against normal", value: `${signed(d.an)}${f.tempUnit}` }, { label: "average", value: `${f.num(f.tempExact(d.mean), 1)}${f.tempUnit}` }]} /> : null; }} />
              <Bar dataKey="an" radius={[3, 3, 0, 0]} isAnimationActive={false}>{years.map((r) => <Cell key={r.year} fill={r.an >= 0 ? "var(--color-extreme)" : "var(--color-series-1)"} />)}</Bar>
            </BarChart></Plot>} />
        </Panel>

        <div className="grid gap-5 lg:grid-cols-2">
          <Panel>
            <ChartOrTable title={`Rain by month, ${f.rainUnit}`} note={`${month(wetMonth.month, "long")} is normally the wettest month and ${month(hotMonth.month, "long")} the warmest.`}
              table={<DataTable caption="Monthly rain and temperature" head={["Month", "Normal rain", `Rain ${c.lastYear}`, "Normal temp", `Temp ${c.lastYear}`]} rows={months.map((r, i) => [month(r.m), f.rain(c.months[i].normalRain), f.rain(c.months[i].lastRain), f.temp(r.nt), f.temp(r.lt)])} />}
              chart={<><ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-ink-2"><li className="flex items-center gap-2"><span aria-hidden className="size-3 rounded-sm bg-ink-3" />Normal, {base}</li><li className="flex items-center gap-2"><span aria-hidden className="size-3 rounded-sm bg-series-1" />{c.lastYear}</li></ul>
                <Plot><BarChart data={months} margin={{ top: 8, right: 8, left: -14, bottom: 0 }} barGap={2} accessibilityLayer>
                  <CartesianGrid vertical={false} stroke="var(--color-line)" /><XAxis dataKey="m" tickFormatter={(m: number) => month(m)} minTickGap={4} {...AXIS} /><YAxis width={48} {...AXIS} tickFormatter={(v: number) => f.num(v, rainD)} />
                  <Tooltip cursor={cursor} isAnimationActive={false} content={({ active, payload }) => { const d = active && (payload?.[0]?.payload as (typeof months)[number] | undefined); return d ? <Tip title={month(d.m, "long")} rows={[{ color: "var(--color-ink-3)", label: "normal", value: `${f.num(d.n, rainD)} ${f.rainUnit}` }, { color: "var(--color-series-1)", label: String(c.lastYear), value: `${f.num(d.l, rainD)} ${f.rainUnit}` }]} /> : null; }} />
                  <Bar dataKey="n" fill="var(--color-ink-3)" radius={[4, 4, 0, 0]} isAnimationActive={false} /><Bar dataKey="l" fill="var(--color-series-1)" radius={[4, 4, 0, 0]} isAnimationActive={false} />
                </BarChart></Plot></>} />
          </Panel>
          <Panel>
            <Segmented className="mb-4" label="Kind of extreme" value={extreme} onChange={setExtreme} options={[{ value: "hotDays", label: "Hot days" }, { value: "wetDays", label: "Very wet days" }, { value: "maxDayRain", label: "Wettest day" }]} />
            <ChartOrTable title={EX.title} note={EX.note}
              table={<DataTable caption={EX.title} head={["Year", EX.label]} rows={[...years].reverse().map((r) => [r.year, `${f.num(r.ex, extreme === "maxDayRain" ? rainD : 0)} ${EX.unit}`])} />}
              chart={<Plot><BarChart data={years} margin={{ top: 8, right: 8, left: -14, bottom: 0 }} barCategoryGap={2} accessibilityLayer>
                <CartesianGrid vertical={false} stroke="var(--color-line)" /><XAxis dataKey="year" minTickGap={28} {...AXIS} /><YAxis width={48} {...AXIS} allowDecimals={extreme === "maxDayRain"} />
                <Tooltip cursor={cursor} isAnimationActive={false} content={({ active, payload }) => { const d = active && (payload?.[0]?.payload as (typeof years)[number] | undefined); return d ? <Tip title={String(d.year)} rows={[{ label: EX.label.toLowerCase(), value: `${f.num(d.ex, extreme === "maxDayRain" ? rainD : 0)} ${EX.unit}` }]} /> : null; }} />
                <Bar dataKey="ex" fill={extreme === "hotDays" ? "var(--color-series-2)" : "var(--color-series-1)"} radius={[3, 3, 0, 0]} isAnimationActive={false} />
              </BarChart></Plot>} />
          </Panel>
        </div>

        <Panel title="How to read this">
          <ul className="max-w-3xl list-disc space-y-2 pl-5 text-ink-2 marker:text-cyan">
            <li>The data comes from <Out href="https://power.larc.nasa.gov/">NASA POWER</Out>, which blends observations with models. One cell is about 50 km wide, so it smooths out city heat, coasts and mountains.</li>
            <li>The heaviest local rain is usually underestimated for the same reason. Use rain gauge records for engineering decisions.</li>
            <li>The trend is a straight line with a 95% range. It ignores links between one year and the next, so the true range is somewhat wider.</li>
            <li>One place over 40 years does not show global climate change by itself. For that, see the <Out href="https://www.ipcc.ch/report/ar6/syr/">IPCC synthesis report</Out>.</li>
          </ul>
        </Panel>
      </div>
    </>
  );
}
