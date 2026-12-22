import type { WeatherBundle } from "../weather/types";

export interface Scenario {
  /** Extra rain in mm, spread over 24 hours with a sharp peak. */
  rainAdd: number;
  tempDelta: number;
  windFactor: number;
  humidityDelta: number;
  cycloneKm: number | null;
}

export const NEUTRAL: Scenario = { rainAdd: 0, tempDelta: 0, windFactor: 1, humidityDelta: 0, cycloneKm: null };

export const PRESETS: { id: string; name: string; s: Scenario }[] = [
  { id: "cloudburst", name: "Cloudburst", s: { ...NEUTRAL, rainAdd: 180, windFactor: 1.3 } },
  { id: "cyclone", name: "Cyclone landfall", s: { rainAdd: 220, tempDelta: -2, windFactor: 6, humidityDelta: 15, cycloneKm: 120 } },
  { id: "heatwave", name: "Heatwave", s: { ...NEUTRAL, tempDelta: 12, humidityDelta: 5 } },
  { id: "coldsnap", name: "Cold snap", s: { ...NEUTRAL, tempDelta: -15, windFactor: 1.6 } },
];

const PEAK = 12;
/** Bell-shaped 24-hour hyetograph that sums to 1. */
const SHAPE = (() => {
  const raw = Array.from({ length: 24 }, (_, i) => Math.exp(-((i - PEAK) ** 2) / 18));
  const sum = raw.reduce((a, b) => a + b, 0);
  return raw.map((v) => v / sum);
})();

/** Applies "what if" changes to a forecast. The output is always tagged hypothetical. */
export function simulate(b: WeatherBundle, s: Scenario, from = Date.now()): WeatherBundle {
  const start = Math.max(0, b.hours.findIndex((h) => h.epoch + 3600000 > from));
  const hours = b.hours.map((h, i) => {
    if (i < start) return h;
    const k = i - start;
    const extra = k < 24 ? s.rainAdd * SHAPE[k] : 0;
    const freezing = h.temp + s.tempDelta <= 0;
    const precip = h.precip + extra;
    const wet = extra > 1;
    return {
      ...h,
      temp: h.temp + s.tempDelta,
      feels: h.feels + s.tempDelta,
      rh: Math.min(100, Math.max(5, h.rh + s.humidityDelta)),
      precip,
      // About 1 cm of snow per mm of water when the air is at or below freezing.
      snow: h.snow + (freezing ? extra : 0),
      precipProb: wet ? 100 : h.precipProb,
      gust: h.gust * s.windFactor,
      wind: h.wind * s.windFactor,
      code: wet && h.code < 61 ? (freezing ? 75 : extra > 7.6 ? 65 : 63) : h.code,
    };
  });
  return {
    ...b,
    kind: "hypothetical",
    hours,
    cyclones:
      s.cycloneKm === null
        ? b.cyclones
        : [{ id: "sim", name: "Hypothetical storm", lat: b.lat, lon: b.lon, distanceKm: s.cycloneKm, alertLevel: "n/a", severity: "Hypothetical", url: "", updated: "" }],
  };
}
