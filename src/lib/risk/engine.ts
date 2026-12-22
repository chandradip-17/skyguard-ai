import type { Cyclone, Hour, WeatherBundle } from "../weather/types";
import { isHail, isThunder } from "../weather/codes";
import { factorDefs, HAZARDS, type FactorDef, type FactorKey, type HazardId } from "./thresholds";

export type Level = "LOW" | "MODERATE" | "HIGH" | "EXTREME";
export const LEVELS: Level[] = ["LOW", "MODERATE", "HIGH", "EXTREME"];
export const levelOf = (score: number): Level => LEVELS[Math.min(3, Math.floor(score / 25))];
export const levelIndex = (l: Level) => LEVELS.indexOf(l);

export interface FactorReading extends FactorDef {
  key: FactorKey;
  value: number;
  score: number;
  epoch: number;
}

export interface HazardAssessment {
  id: HazardId;
  level: Level;
  score: number;
  /** false when the inputs were not available, so "Low" must not be claimed. */
  available: boolean;
  peak: number;
  /** Span at the assessed level around the peak. */
  start: number;
  end: number;
  factors: FactorReading[];
  /** The factor that set the level. */
  driver: FactorReading | null;
}

export interface RiskReport {
  score: number;
  level: Level;
  top: HazardAssessment;
  hazards: HazardAssessment[];
  timeline: { epoch: number; scores: Record<HazardId, number> }[];
  from: number;
  to: number;
}

/** Piecewise-linear 0-100: 25, 50 and 75 are reached exactly at the three thresholds. Works in both directions. */
export function scoreOf(v: number, def: Pick<FactorDef, "t" | "zero">): number {
  const [m, h, e] = def.t;
  const dir = m >= def.zero ? 1 : -1;
  const x = v * dir;
  const stops = [def.zero, m, h, e, e + (e - h)].map((s) => s * dir);
  if (x <= stops[0]) return 0;
  for (let i = 1; i < stops.length; i++) {
    if (x < stops[i]) return (i - 1) * 25 + (25 * (x - stops[i - 1])) / (stops[i] - stops[i - 1]);
  }
  return 100;
}

/** NWS heat index (Rothfusz regression with adjustments), in and out in Celsius. */
export function heatIndex(tc: number, rh: number): number {
  const t = tc * 1.8 + 32;
  const simple = 0.5 * (t + 61 + (t - 68) * 1.2 + rh * 0.094);
  let hi = (simple + t) / 2;
  if (hi >= 80) {
    hi =
      -42.379 + 2.04901523 * t + 10.14333127 * rh - 0.22475541 * t * rh - 0.00683783 * t * t -
      0.05481717 * rh * rh + 0.00122874 * t * t * rh + 0.00085282 * t * rh * rh - 0.00000199 * t * t * rh * rh;
    if (rh < 13 && t >= 80 && t <= 112) hi -= ((13 - rh) / 4) * Math.sqrt((17 - Math.abs(t - 95)) / 17);
    else if (rh > 85 && t >= 80 && t <= 87) hi += ((rh - 85) / 10) * ((87 - t) / 5);
  }
  return (hi - 32) / 1.8;
}

/** Environment Canada / NWS wind chill. Defined for 10°C and below with wind above 4.8 km/h. */
export function windChill(tc: number, kmh: number): number {
  if (tc > 10 || kmh <= 4.8) return tc;
  const v = Math.pow(kmh, 0.16);
  return 13.12 + 0.6215 * tc - 11.37 * v + 0.3965 * tc * v;
}

type Reading = [FactorKey, number, number?];

export interface AssessOptions {
  from?: number;
  horizonHours?: number;
}

export function assess(bundle: WeatherBundle, opts: AssessOptions = {}): RiskReport {
  const horizon = opts.horizonHours ?? 72;
  const all = bundle.hours;
  const from = opts.from ?? Date.now();
  let startIdx = all.findIndex((h) => h.epoch + 3600000 > from);
  if (startIdx < 0) startIdx = Math.max(0, all.length - 1);
  const endIdx = Math.min(all.length, startIdx + horizon);

  const levels = bundle.river?.levels ?? null;
  const defs = factorDefs(bundle.lat, levels);
  const rain24 = trailing(all, 24, (h) => h.precip);
  const snow24 = trailing(all, 24, (h) => h.snow);
  const warmLowland = Math.abs(bundle.lat) < 30 && bundle.elevation < 1000;
  const nearest = nearestCyclone(bundle.cyclones);

  const perHazard = Object.fromEntries(HAZARDS.map((h) => [h, [] as { epoch: number; readings: FactorReading[]; score: number }[]])) as Record<
    HazardId,
    { epoch: number; readings: FactorReading[]; score: number }[]
  >;
  const available = Object.fromEntries(HAZARDS.map((h) => [h, false])) as Record<HazardId, boolean>;

  for (let i = startIdx; i < endIdx; i++) {
    const h = all[i];
    const add = (id: HazardId, readings: Reading[]) => {
      const list = readings.map(([key, value, override]) => ({ ...defs[key], key, value, epoch: h.epoch, score: override ?? scoreOf(value, defs[key]) }));
      if (list.length) available[id] = true;
      perHazard[id].push({ epoch: h.epoch, readings: list, score: list.reduce((m, r) => Math.max(m, r.score), 0) });
    };

    add("rain", [["rain1h", h.precip], ["rain24h", rain24[i]]]);

    const flood: Reading[] = [["pluvial", rain24[i]]];
    if (levels && bundle.river) {
      const d = riverAt(bundle.river.days, h.epoch);
      if (d !== null) flood.push(["river", d]);
    }
    add("flood", flood);

    add("thunderstorm", stormReadings(h));
    add("wind", [["gust", h.gust]]);
    add("cyclone", bundle.cyclones === null ? [] : i - startIdx < 24 && nearest ? [["cycloneKm", nearest.distanceKm]] : [["cycloneKm", 99999]]);
    add("heat", [["heatIndex", heatIndex(h.temp, h.rh)]]);
    const cold: Reading[] = [["windChill", windChill(h.temp, h.wind)]];
    if (warmLowland) cold.push(["minTemp", h.temp]);
    add("cold", cold);
    add("snow", [["snow24h", snow24[i]]]);
    add("fog", h.visibility === null ? [] : [["visibility", h.visibility]]);
    add("air", h.aqi === null ? [] : [["aqi", h.aqi]]);
  }

  const hazards = HAZARDS.map((id) => summarise(id, perHazard[id], available[id]));
  const ranked = [...hazards].sort((a, b) => b.score - a.score);
  const top = ranked[0];
  return {
    score: Math.round(top.score),
    level: top.level,
    top,
    hazards: ranked,
    timeline: perHazard.rain.map((r, i) => ({
      epoch: r.epoch,
      scores: Object.fromEntries(HAZARDS.map((id) => [id, perHazard[id][i].score])) as Record<HazardId, number>,
    })),
    from: all[startIdx]?.epoch ?? from,
    to: (all[endIdx - 1]?.epoch ?? from) + 3600000,
  };
}

/**
 * Thunderstorm rules: a storm code is MODERATE on its own, HIGH with hail or strong CAPE,
 * EXTREME with hail and very strong CAPE. CAPE without a storm code needs a real rain chance
 * and can never exceed MODERATE, because energy alone does not make a storm.
 */
function stormReadings(h: Hour): Reading[] {
  const cape = h.cape;
  const thunder = isThunder(h.code);
  const stage = !thunder ? 0 : isHail(h.code) ? (cape !== null && cape >= 2500 ? 3 : 2) : cape !== null && cape >= 2500 ? 2 : 1;
  const out: Reading[] = [["storm", stage, stage === 0 ? 0 : stage * 25 + 5]];
  if (cape !== null) {
    const raw = scoreOf(cape, { t: [1000, 2500, 4000], zero: 0 });
    const likely = thunder || (h.precipProb ?? 0) >= 40;
    out.push(["cape", cape, thunder ? raw : likely ? Math.min(raw, 45) : Math.min(raw, 20)]);
  }
  return out;
}

function trailing(hours: Hour[], n: number, pick: (h: Hour) => number): number[] {
  let sum = 0;
  return hours.map((h, i) => {
    sum += pick(h);
    if (i >= n) sum -= pick(hours[i - n]);
    return Math.max(0, Math.round(sum * 100) / 100);
  });
}

function riverAt(days: { epoch: number; discharge: number }[], epoch: number): number | null {
  let v: number | null = null;
  for (const d of days) if (d.epoch <= epoch) v = d.discharge;
  return v;
}

const nearestCyclone = (list: Cyclone[] | null) =>
  list?.length ? list.reduce((a, b) => (b.distanceKm < a.distanceKm ? b : a)) : null;

function summarise(id: HazardId, rows: { epoch: number; readings: FactorReading[]; score: number }[], ok: boolean): HazardAssessment {
  if (!rows.length || !ok) {
    return { id, level: "LOW", score: 0, available: false, peak: 0, start: 0, end: 0, factors: [], driver: null };
  }
  let peakIdx = 0;
  rows.forEach((r, i) => {
    if (r.score > rows[peakIdx].score) peakIdx = i;
  });
  const level = levelOf(rows[peakIdx].score);
  let a = peakIdx;
  let b = peakIdx;
  while (a > 0 && levelOf(rows[a - 1].score) === level) a--;
  while (b < rows.length - 1 && levelOf(rows[b + 1].score) === level) b++;

  // Each factor is shown at its own worst hour, so the evidence is complete rather than a single snapshot.
  const best = new Map<FactorKey, FactorReading>();
  for (const r of rows) for (const f of r.readings) {
    const cur = best.get(f.key);
    if (!cur || f.score > cur.score || (f.score === cur.score && worse(f, cur))) best.set(f.key, f);
  }
  const factors = [...best.values()].sort((x, y) => y.score - x.score);
  return { id, level, score: rows[peakIdx].score, available: true, peak: rows[peakIdx].epoch, start: rows[a].epoch, end: rows[b].epoch + 3600000, factors, driver: factors[0] ?? null };
}

const worse = (a: FactorReading, b: FactorReading) => (a.t[0] >= a.zero ? a.value > b.value : a.value < b.value);

/** Daily-aggregate version for the map grid, where fetching hourly series for every cell would be wasteful. */
export function scoreGridCell(c: { lat: number; rain: number; gust: number; tmax: number; rh: number; tmin: number; wind: number; snow: number }): {
  score: number;
  hazard: HazardId;
} {
  const d = factorDefs(c.lat);
  const list: [HazardId, number][] = [
    ["rain", scoreOf(c.rain, d.rain24h)],
    ["wind", scoreOf(c.gust, d.gust)],
    ["heat", scoreOf(heatIndex(c.tmax, c.rh), d.heatIndex)],
    ["cold", scoreOf(windChill(c.tmin, c.wind), d.windChill)],
    ["snow", scoreOf(c.snow, d.snow24h)],
  ];
  const [hazard, score] = list.reduce((a, b) => (b[1] > a[1] ? b : a));
  return { score: Math.round(score), hazard };
}
