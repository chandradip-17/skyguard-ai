"use client";
import { Cloud, Droplet, Eye, Gauge, Haze, Navigation, Sun, Sunrise, Sunset, Umbrella } from "lucide-react";
import type { ReactNode } from "react";
import { ahead } from "@/lib/advice/advice";
import { useT } from "@/lib/hooks";
import { aqiBand, compass, uvBand } from "@/lib/weather/codes";
import type { WeatherBundle } from "@/lib/weather/types";
import type { Fmt } from "@/lib/weather/units";

export function Metrics({ b, f }: { b: WeatherBundle; f: Fmt }) {
  const t = useT();
  const c = b.current!;
  const d = b.days[0];
  const prob = Math.max(...ahead(b, 24).map((h) => h.precipProb ?? 0));
  const items: { icon: ReactNode; label: string; value: string; note: string }[] = [
    { icon: <Navigation style={{ transform: `rotate(${c.windDir + 135}deg)` }} />, label: t("ui.wind"), value: f.wind(c.wind), note: `From ${compass(c.windDir)}, ${t("ui.gust").toLowerCase()} ${f.wind(c.gust)}` },
    { icon: <Umbrella />, label: t("ui.rainChance"), value: `${f.num(prob)}%`, note: `${t("ui.next24")}, ${f.rain(ahead(b, 24).reduce((a, h) => a + h.precip, 0))}` },
    { icon: <Haze />, label: t("ui.aqi"), value: b.air?.usAqi == null ? "Unavailable" : f.num(b.air.usAqi), note: b.air?.usAqi == null ? "No air quality data here" : `${aqiBand(b.air.usAqi)}, US AQI` },
    { icon: <Droplet />, label: t("ui.humidity"), value: `${f.num(c.rh)}%`, note: "Relative humidity" },
    { icon: <Eye />, label: t("ui.visibility"), value: c.visibility === null ? "Unavailable" : f.distance(c.visibility), note: "Modelled, local fog can be worse" },
    { icon: <Gauge />, label: t("ui.pressure"), value: `${f.num(c.pressure)} hPa`, note: "At sea level" },
    { icon: <Sun />, label: t("ui.uv"), value: c.uv === null ? "Unavailable" : f.num(c.uv, 1), note: d.uvMax === null ? "" : `Peaks at ${f.num(d.uvMax, 1)} today, ${uvBand(d.uvMax).toLowerCase()}` },
    { icon: <Cloud />, label: t("ui.cloud"), value: `${f.num(c.cloud)}%`, note: "Of the sky" },
    { icon: <Sunrise />, label: t("ui.sunrise"), value: d.sunrise ? f.time(d.sunrise) : "None today", note: "Local time" },
    { icon: <Sunset />, label: t("ui.sunset"), value: d.sunset ? f.time(d.sunset) : "None today", note: "Local time" },
  ];
  return (
    <dl className="glass grid grid-cols-2 gap-px overflow-hidden bg-line p-0 sm:grid-cols-3 lg:grid-cols-5">
      {items.map((m) => (
        <div key={m.label} className="flex flex-col bg-surface p-4 sm:p-5">
          <dt className="flex items-center gap-2 text-sm text-ink-2 [&>svg]:size-4 [&>svg]:text-cyan" >{m.icon}{m.label}</dt>
          <dd className="mt-1.5"><span className="block font-display text-2xl font-semibold">{m.value}</span><span className="block text-sm text-ink-3">{m.note}</span></dd>
        </div>
      ))}
    </dl>
  );
}
