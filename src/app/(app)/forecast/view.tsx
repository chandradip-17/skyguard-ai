"use client";
import { Droplets, Sunrise, Sunset, Wind } from "lucide-react";
import { useState } from "react";
import { ahead } from "@/lib/advice/advice";
import { useT } from "@/lib/hooks";
import { compass, condition } from "@/lib/weather/codes";
import { ChartOrTable, DataTable, HourlyChart } from "@/components/weather/charts";
import { Glyph } from "@/components/weather/Glyph";
import { SourceLine, WithWeather } from "@/components/weather/WithWeather";
import { cx, KindTag, PageHead, Panel, Segmented } from "@/components/ui";

type Metric = "temp" | "rain" | "wind";

export function Forecast() {
  const t = useT();
  const [metric, setMetric] = useState<Metric>("temp");
  const [span, setSpan] = useState<"24" | "72" | "168">("24");
  const [day, setDay] = useState(0);
  return (
    <WithWeather>
      {({ place, b, f }) => {
        const days = b.days.slice(0, 7);
        const d = days[Math.min(day, days.length - 1)];
        const key = f.dayKey(d.epoch);
        const dayHours = b.hours.filter((h) => f.dayKey(h.epoch) === key);
        const hours = ahead(b, +span);
        const cells = (hs: typeof hours) => hs.map((h) => [f.when(h.epoch), t(`cond.${condition(h.code)}`), f.temp(h.temp), f.temp(h.feels), h.precipProb === null ? "n/a" : `${h.precipProb}%`, f.rain(h.precip), `${f.wind(h.wind)} ${compass(h.windDir)}`, f.wind(h.gust)]);
        const head = ["Time", "Condition", "Temp", "Feels like", "Rain chance", "Rain", "Wind", "Gusts"];
        return (
          <>
            <PageHead title={`${t("nav.forecast")}: ${place.name}`} aside={<KindTag kind="forecast" />}>Hour by hour and day by day. Confidence drops noticeably after about three days.</PageHead>
            <div className="space-y-5">
              <Panel>
                <div className="mb-5 flex flex-wrap gap-3">
                  <Segmented label="Variable" value={metric} onChange={setMetric} options={[{ value: "temp", label: "Temperature" }, { value: "rain", label: "Rain" }, { value: "wind", label: "Wind" }]} />
                  <Segmented label="Time span" value={span} onChange={setSpan} options={[{ value: "24", label: "24 hours" }, { value: "72", label: "3 days" }, { value: "168", label: "7 days" }]} />
                </div>
                <ChartOrTable title={{ temp: "Temperature", rain: "Rain", wind: "Wind" }[metric]} chart={<HourlyChart hours={hours} f={f} metric={metric} height={300} />} table={<DataTable caption="Hourly forecast" head={head} rows={cells(hours)} />} />
              </Panel>
              <Panel title={t("ui.week")}>
                <div role="group" aria-label="Choose a day" className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto p-1">
                  {days.map((x, i) => (
                    <button key={x.epoch} type="button" aria-pressed={i === day} onClick={() => setDay(i)} className={cx("tnum flex min-w-24 flex-1 flex-col items-center gap-1 rounded-2xl border px-3 py-3 transition-colors duration-150", i === day ? "border-sky bg-raised" : "border-line hover:border-line-strong hover:bg-raised/50")}>
                      <span className="text-sm font-medium">{i === 0 ? t("ui.today") : f.weekday(x.epoch)}</span><Glyph code={x.code} className="size-9" />
                      <span><span className="font-semibold">{f.deg(x.tmax)}</span> <span className="text-ink-3">{f.deg(x.tmin)}</span></span>
                      <span className="flex items-center gap-1 text-xs text-ink-2"><Droplets aria-hidden className="size-3 text-series-1" />{x.precipProb === null ? "n/a" : `${x.precipProb}%`}</span>
                    </button>
                  ))}
                </div>
                <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
                  <div>
                    <h3 className="text-xl font-semibold">{f.dayLong(d.epoch)}</h3>
                    <p className="text-ink-2">{t(`cond.${condition(d.code)}`)}</p>
                    <dl className="mt-4 space-y-2.5 text-ink-2 [&_dd]:font-medium [&_dd]:text-ink [&_div]:flex [&_div]:items-center [&_div]:justify-between [&_dt]:flex [&_dt]:items-center [&_dt]:gap-2 [&_svg]:size-4 [&_svg]:text-cyan">
                      <div><dt><Droplets aria-hidden />Total rain</dt><dd>{f.rain(d.precip)}</dd></div>
                      <div><dt><Wind aria-hidden />Strongest gust</dt><dd>{f.wind(d.gustMax)}</dd></div>
                      <div><dt><Sunrise aria-hidden />{t("ui.sunrise")}</dt><dd>{d.sunrise ? f.time(d.sunrise) : "None"}</dd></div>
                      <div><dt><Sunset aria-hidden />{t("ui.sunset")}</dt><dd>{d.sunset ? f.time(d.sunset) : "None"}</dd></div>
                      <div><dt>{t("ui.feels")}</dt><dd>{f.temp(d.feelsMin)} to {f.temp(d.feelsMax)}</dd></div>
                      <div><dt>{t("ui.uv")}, peak</dt><dd>{d.uvMax === null ? "Unavailable" : f.num(d.uvMax, 1)}</dd></div>
                    </dl>
                  </div>
                  <DataTable caption={`Hourly forecast for ${f.dayLong(d.epoch)}`} head={head} rows={cells(dayHours)} />
                </div>
              </Panel>
              <SourceLine b={b} f={f} />
            </div>
          </>
        );
      }}
    </WithWeather>
  );
}
