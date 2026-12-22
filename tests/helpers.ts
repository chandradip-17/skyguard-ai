import type { Hour, WeatherBundle } from "@/lib/weather/types";

export const T0 = Date.UTC(2026, 5, 1, 0);

export function bundle(over: Partial<WeatherBundle> = {}, hour: (i: number) => Partial<Hour> = () => ({})): WeatherBundle {
  const hours = Array.from({ length: 96 }, (_, i): Hour => ({
    epoch: T0 + (i - 24) * 3600000, temp: 20, feels: 20, rh: 50, precip: 0, precipProb: 0, snow: 0, cloud: 10, pressure: 1015,
    visibility: 20000, wind: 8, windDir: 180, gust: 15, code: 0, isDay: true, uv: 3, cape: 0, aqi: 30, ...hour(i - 24),
  }));
  return {
    kind: "forecast", lat: 50, lon: 8, elevation: 100, timezone: "UTC", current: null, hours,
    days: Array.from({ length: 7 }, (_, i) => ({
      epoch: T0 + i * 86400000 + 43200000, code: 0, tmax: 24, tmin: 14, feelsMax: 24, feelsMin: 14, precip: 0, precipProb: 0, windMax: 10,
      gustMax: 15, windDir: 180, sunrise: null, sunset: null, uvMax: 4, et0: 4,
    })),
    air: null, river: null, cyclones: [], source: { name: "test", url: "", note: "" }, fetchedAt: T0, missing: [], ...over,
  };
}
