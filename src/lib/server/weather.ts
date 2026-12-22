import "server-only";
import { haversineKm } from "../geo";
import type { Air, Cyclone, Day, Hour, River, WeatherBundle } from "../weather/types";
import { getJson } from "./http";
import { snap } from "./query";

type Series = Record<string, (number | null)[]> & { time: string[] };
interface OmForecast {
  latitude: number;
  longitude: number;
  elevation: number;
  timezone: string;
  utc_offset_seconds: number;
  current?: Record<string, number> & { time: string };
  hourly: Series;
  daily: Series & { sunrise?: unknown; sunset?: unknown };
}

const HOURLY =
  "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,precipitation_probability,snowfall,cloud_cover,pressure_msl,visibility,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code,is_day,uv_index,cape";
const DAILY =
  "weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,sunrise,sunset,uv_index_max,et0_fao_evapotranspiration";
const CURRENT =
  "temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code,is_day,visibility,uv_index";

/** Local ISO time plus the response's UTC offset to epoch milliseconds. */
export const toEpoch = (iso: string, offset: number) => Date.parse(`${iso.length === 10 ? `${iso}T00:00` : iso}:00Z`) - offset * 1000;

const n0 = (v: number | null | undefined) => v ?? 0;
const nul = (v: number | null | undefined) => v ?? null;

export function parseHours(om: OmForecast, aqi?: Map<number, number>): Hour[] {
  const h = om.hourly;
  const out: Hour[] = [];
  h.time.forEach((t, i) => {
    // A row without temperature is a gap at the end of a model run: skip it rather than invent a value.
    const temp = h.temperature_2m?.[i];
    if (temp === null || temp === undefined) return;
    const epoch = toEpoch(t, om.utc_offset_seconds);
    out.push({
      epoch,
      temp,
      feels: h.apparent_temperature?.[i] ?? temp,
      rh: n0(h.relative_humidity_2m?.[i]),
      precip: n0(h.precipitation?.[i]),
      precipProb: nul(h.precipitation_probability?.[i]),
      snow: n0(h.snowfall?.[i]),
      cloud: n0(h.cloud_cover?.[i]),
      pressure: n0(h.pressure_msl?.[i]),
      visibility: nul(h.visibility?.[i]),
      wind: n0(h.wind_speed_10m?.[i]),
      windDir: n0(h.wind_direction_10m?.[i]),
      gust: n0(h.wind_gusts_10m?.[i]),
      code: n0(h.weather_code?.[i]),
      isDay: h.is_day?.[i] === 1,
      uv: nul(h.uv_index?.[i]),
      cape: nul(h.cape?.[i]),
      aqi: aqi?.get(epoch) ?? null,
    });
  });
  return out;
}

export function parseDays(om: OmForecast): Day[] {
  const d = om.daily;
  const sun = (v: unknown, i: number) => {
    const s = (v as string[] | undefined)?.[i];
    return s ? toEpoch(s, om.utc_offset_seconds) : null;
  };
  return d.time.flatMap((t, i) => {
    const tmax = d.temperature_2m_max?.[i];
    const tmin = d.temperature_2m_min?.[i];
    if (tmax == null || tmin == null) return [];
    return [{
      epoch: toEpoch(t, om.utc_offset_seconds) + 12 * 3600000, // noon, so the date survives any formatting zone drift
      code: n0(d.weather_code?.[i]),
      tmax,
      tmin,
      feelsMax: d.apparent_temperature_max?.[i] ?? tmax,
      feelsMin: d.apparent_temperature_min?.[i] ?? tmin,
      precip: n0(d.precipitation_sum?.[i]),
      precipProb: nul(d.precipitation_probability_max?.[i]),
      windMax: n0(d.wind_speed_10m_max?.[i]),
      gustMax: n0(d.wind_gusts_10m_max?.[i]),
      windDir: n0(d.wind_direction_10m_dominant?.[i]),
      sunrise: sun(d.sunrise, i),
      sunset: sun(d.sunset, i),
      uvMax: nul(d.uv_index_max?.[i]),
      et0: nul(d.et0_fao_evapotranspiration?.[i]),
    }];
  });
}

/** Return level for period T from annual maxima, Gumbel by method of moments (the approach GloFAS documents). */
export function gumbel(maxima: number[], T: number): number {
  const mean = maxima.reduce((a, b) => a + b, 0) / maxima.length;
  const sd = Math.sqrt(maxima.reduce((a, b) => a + (b - mean) ** 2, 0) / (maxima.length - 1));
  const beta = (sd * Math.sqrt(6)) / Math.PI;
  return mean - 0.5772 * beta - beta * Math.log(-Math.log(1 - 1 / T));
}

interface OmFlood { utc_offset_seconds: number; daily: { time: string[]; river_discharge: (number | null)[] } }

async function fetchRiver(lat: number, lon: number): Promise<River | null> {
  const base = `https://flood-api.open-meteo.com/v1/flood?latitude=${lat}&longitude=${lon}&daily=river_discharge`;
  const lastYear = new Date().getUTCFullYear() - 1;
  const [now, hist] = await Promise.all([
    getJson<OmFlood>("GloFAS river forecast", `${base}&past_days=1&forecast_days=7`, { revalidate: 10800 }),
    getJson<OmFlood>("GloFAS river history", `${base}&start_date=${lastYear - 24}-01-01&end_date=${lastYear}-12-31`, { revalidate: 2592000, timeoutMs: 12000 }),
  ]);
  const days = now.daily.time.flatMap((t, i) => {
    const q = now.daily.river_discharge[i];
    return q == null ? [] : [{ epoch: toEpoch(t, now.utc_offset_seconds), discharge: q }];
  });
  if (!days.length) return null;
  const byYear = new Map<string, number>();
  hist.daily.time.forEach((t, i) => {
    const q = hist.daily.river_discharge[i];
    if (q != null) byYear.set(t.slice(0, 4), Math.max(byYear.get(t.slice(0, 4)) ?? 0, q));
  });
  const maxima = [...byYear.values()];
  const mean = maxima.reduce((a, b) => a + b, 0) / (maxima.length || 1);
  // Below about 20 m³/s at the yearly peak the 5 km cell holds no river worth warning about.
  if (maxima.length < 15 || mean < 20) return { days, levels: null };
  const [rp2, rp5, rp20] = [2, 5, 20].map((T) => gumbel(maxima, T));
  return { days, levels: rp2 > 0 && rp5 > rp2 && rp20 > rp5 ? { rp2, rp5, rp20, years: maxima.length } : null };
}

export interface GdacsFeature {
  geometry: { coordinates: [number, number] };
  properties: {
    eventtype: string; eventid: number; name: string; htmldescription: string; alertlevel: string; iscurrent: string; country: string;
    fromdate: string; todate: string; datemodified: string; source: string;
    url: { report: string }; severitydata?: { severitytext?: string };
  };
}

export async function gdacsEvents(): Promise<GdacsFeature[]> {
  const r = await getJson<{ features: GdacsFeature[] }>("GDACS", "https://www.gdacs.org/gdacsapi/api/events/geteventlist/EVENTS4APP", { revalidate: 900 });
  return r.features.filter((f) => f.properties.iscurrent === "true" && ["TC", "FL"].includes(f.properties.eventtype));
}

export async function getWeather(latIn: number, lonIn: number): Promise<WeatherBundle> {
  const lat = snap(latIn);
  const lon = snap(lonIn);
  const q = `latitude=${lat}&longitude=${lon}&timezone=auto`;
  const [forecast, air, river, events] = await Promise.allSettled([
    getJson<OmForecast>("Open-Meteo", `https://api.open-meteo.com/v1/forecast?${q}&current=${CURRENT}&hourly=${HOURLY}&daily=${DAILY}&past_days=1&forecast_days=8`, { revalidate: 600 }),
    getJson<OmForecast>("Open-Meteo air quality", `https://air-quality-api.open-meteo.com/v1/air-quality?${q}&current=us_aqi,pm2_5,pm10,ozone,nitrogen_dioxide&hourly=us_aqi&past_days=1&forecast_days=5`, { revalidate: 1800 }),
    fetchRiver(lat, lon),
    gdacsEvents(),
  ]);
  if (forecast.status === "rejected") throw forecast.reason;
  const om = forecast.value;
  const missing: string[] = [];

  let airNow: Air | null = null;
  const aqi = new Map<number, number>();
  if (air.status === "fulfilled") {
    const a = air.value;
    a.hourly.time.forEach((t, i) => {
      const v = a.hourly.us_aqi?.[i];
      if (v != null) aqi.set(toEpoch(t, a.utc_offset_seconds), v);
    });
    const c = a.current;
    if (c) airNow = { epoch: toEpoch(c.time, a.utc_offset_seconds), usAqi: nul(c.us_aqi), pm25: nul(c.pm2_5), pm10: nul(c.pm10), o3: nul(c.ozone), no2: nul(c.nitrogen_dioxide) };
  } else missing.push("air quality");

  if (river.status === "rejected") missing.push("river discharge");

  let cyclones: Cyclone[] | null = null;
  if (events.status === "fulfilled") {
    cyclones = events.value
      .filter((f) => f.properties.eventtype === "TC")
      .map((f) => {
        const [x, y] = f.geometry.coordinates;
        const p = f.properties;
        return { id: String(p.eventid), name: p.name, lat: y, lon: x, distanceKm: Math.round(haversineKm(lat, lon, y, x)), alertLevel: p.alertlevel, severity: p.severitydata?.severitytext ?? "", url: p.url.report, updated: p.datemodified };
      })
      .sort((a, b) => a.distanceKm - b.distanceKm);
  } else missing.push("tropical cyclones");

  const c = om.current;
  return {
    kind: "forecast",
    lat,
    lon,
    elevation: om.elevation,
    timezone: om.timezone,
    current: c
      ? {
          epoch: toEpoch(c.time, om.utc_offset_seconds),
          temp: c.temperature_2m,
          feels: c.apparent_temperature,
          rh: c.relative_humidity_2m,
          precip: c.precipitation,
          cloud: c.cloud_cover,
          pressure: c.pressure_msl,
          wind: c.wind_speed_10m,
          windDir: c.wind_direction_10m,
          gust: c.wind_gusts_10m,
          code: c.weather_code,
          isDay: c.is_day === 1,
          visibility: nul(c.visibility),
          uv: nul(c.uv_index),
        }
      : null,
    hours: parseHours(om, aqi),
    days: parseDays(om).slice(1), // drop yesterday, which was fetched only for 24-hour rain totals
    air: airNow,
    river: river.status === "fulfilled" ? river.value : null,
    cyclones,
    source: { name: "Open-Meteo", url: "https://open-meteo.com/", note: "Best available national weather model for this point" },
    fetchedAt: Date.now(),
    missing,
  };
}

export interface ReplayEvent { id: string; name: string; place: string; lat: number; lon: number; start: string; end: string; from: string; what: string }

export async function getReplay(e: ReplayEvent): Promise<WeatherBundle> {
  const om = await getJson<OmForecast>(
    "Open-Meteo archive (ERA5)",
    `https://archive-api.open-meteo.com/v1/archive?latitude=${e.lat}&longitude=${e.lon}&start_date=${e.start}&end_date=${e.end}&timezone=auto&hourly=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation,snowfall,cloud_cover,pressure_msl,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant`,
    { revalidate: 2592000 },
  );
  return {
    kind: "reanalysis", lat: e.lat, lon: e.lon, elevation: om.elevation, timezone: om.timezone, current: null,
    hours: parseHours(om), days: parseDays(om), air: null, river: null, cyclones: null,
    source: { name: "ERA5 reanalysis (ECMWF, Copernicus) via Open-Meteo", url: "https://open-meteo.com/en/docs/historical-weather-api", note: "Reconstruction of past weather on a coarse grid; it smooths local extremes" },
    fetchedAt: Date.now(), missing: ["visibility", "storm energy", "air quality", "river discharge", "cyclone positions"],
  };
}
