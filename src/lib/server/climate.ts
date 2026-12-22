import "server-only";
import { getJson } from "./http";

type Daily = Record<string, number>;
interface Power { properties: { parameter: { T2M: Daily; T2M_MAX: Daily; T2M_MIN: Daily; PRECTOTCORR: Daily } } }

export interface ClimateSummary {
  years: { year: number; mean: number; anomaly: number; rain: number; hotDays: number; wetDays: number; maxDayRain: number }[];
  months: { month: number; normalMean: number; normalRain: number; lastMean: number; lastRain: number }[];
  baseline: { from: number; to: number; mean: number; rain: number; hotThreshold: number; wetThreshold: number };
  trend: { perDecade: number; ci: number };
  lastYear: number;
}

/** Ordinary least squares slope with a 95% interval. Residual autocorrelation is ignored, which the page says. */
export function trend(xs: number[], ys: number[]) {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  const sxx = xs.reduce((a, x) => a + (x - mx) ** 2, 0);
  const slope = xs.reduce((a, x, i) => a + (x - mx) * (ys[i] - my), 0) / sxx;
  const sse = ys.reduce((a, y, i) => a + (y - my - slope * (xs[i] - mx)) ** 2, 0);
  return { perDecade: slope * 10, ci: 10 * 1.96 * Math.sqrt(sse / (n - 2) / sxx) };
}

const quantile = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))];

export function summarise(p: Power["properties"]["parameter"], lastYear: number): ClimateSummary {
  const B0 = 1991;
  const B1 = 2020;
  const year = new Map<number, { t: number[]; tx: number[]; r: number[] }>();
  const base = Array.from({ length: 12 }, () => ({ t: [] as number[], r: 0 }));
  const last = Array.from({ length: 12 }, () => ({ t: [] as number[], r: 0 }));
  const baseMax: number[] = [];
  const baseWet: number[] = [];
  for (const [key, t] of Object.entries(p.T2M)) {
    const tx = p.T2M_MAX[key];
    const r = p.PRECTOTCORR[key];
    if (t <= -990 || tx <= -990 || r <= -990) continue; // -999 is the fill value
    const y = +key.slice(0, 4);
    const m = +key.slice(4, 6) - 1;
    const row = year.get(y) ?? { t: [], tx: [], r: [] };
    row.t.push(t); row.tx.push(tx); row.r.push(r);
    year.set(y, row);
    if (y >= B0 && y <= B1) {
      base[m].t.push(t); base[m].r += r;
      baseMax.push(tx);
      if (r >= 1) baseWet.push(r);
    }
    if (y === lastYear) { last[m].t.push(t); last[m].r += r; }
  }
  const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  baseMax.sort((a, b) => a - b);
  baseWet.sort((a, b) => a - b);
  const hot = quantile(baseMax, 0.95);
  const wet = baseWet.length ? quantile(baseWet, 0.95) : 1;
  const complete = [...year].filter(([, v]) => v.t.length >= 350).sort((a, b) => a[0] - b[0]);
  const inBase = complete.filter(([y]) => y >= B0 && y <= B1);
  const mean = avg(inBase.map(([, v]) => avg(v.t)));
  const rain = avg(inBase.map(([, v]) => sum(v.r)));
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const years = complete.map(([y, v]) => ({
    year: y, mean: r2(avg(v.t)), anomaly: r2(avg(v.t) - mean), rain: Math.round(sum(v.r)),
    hotDays: v.tx.filter((x) => x > hot).length, wetDays: v.r.filter((x) => x > wet).length, maxDayRain: r2(Math.max(...v.r)),
  }));
  return {
    years,
    months: base.map((b, i) => ({
      month: i, normalMean: r2(avg(b.t)), normalRain: r2(b.r / (B1 - B0 + 1)), lastMean: r2(avg(last[i].t)), lastRain: r2(last[i].r),
    })),
    baseline: { from: B0, to: B1, mean: r2(mean), rain: Math.round(rain), hotThreshold: r2(hot), wetThreshold: r2(wet) },
    trend: trend(years.map((y) => y.year), years.map((y) => y.mean)),
    lastYear,
  };
}

export async function getClimate(lat: number, lon: number) {
  // The most recent full year is complete only after NASA's processing lag of a few weeks.
  const now = new Date();
  const lastYear = now.getUTCFullYear() - (now.getUTCMonth() < 2 ? 2 : 1);
  const r = await getJson<Power>(
    "NASA POWER",
    `https://power.larc.nasa.gov/api/temporal/daily/point?parameters=T2M,T2M_MAX,T2M_MIN,PRECTOTCORR&community=AG&longitude=${lon}&latitude=${lat}&start=19810101&end=${lastYear}1231&format=JSON`,
    { revalidate: 2592000, timeoutMs: 30000 },
  );
  return summarise(r.properties.parameter, lastYear);
}
