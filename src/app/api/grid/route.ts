import { z } from "zod";
import { scoreGridCell } from "@/lib/risk/engine";
import { bad, fail, getJson, limited } from "@/lib/server/http";
import { latSchema, params } from "@/lib/server/query";

const schema = z.object({ s: latSchema, n: latSchema, w: z.coerce.number().min(-540).max(540), e: z.coerce.number().min(-540).max(540) });
const COLS = 8;
const ROWS = 6;
const STEPS = [0.1, 0.25, 0.5, 1, 2, 3, 5, 10, 15, 20, 30, 45];

interface Cell {
  current: { temperature_2m: number; relative_humidity_2m: number; wind_speed_10m: number; wind_direction_10m: number; cloud_cover: number; precipitation: number };
  daily: Record<string, number[]>;
}

/** Samples the viewport on a snapped lattice so panning a little reuses the cached grid. */
export async function GET(req: Request) {
  const stop = limited(req, "grid", 30);
  if (stop) return stop;
  const q = schema.safeParse(params(req));
  if (!q.success || q.data.n <= q.data.s || q.data.e <= q.data.w) return bad("That map area is not valid.");
  const { s, n, w, e } = q.data;
  const pick = (span: number, count: number) => STEPS.find((x) => x * (count - 1) >= span) ?? 45;
  const dLat = pick(n - s, ROWS);
  const dLon = pick(Math.min(e - w, 360), COLS);
  const lat0 = Math.floor(s / dLat) * dLat;
  const lon0 = Math.floor(w / dLon) * dLon;
  const pts: { lat: number; lon: number }[] = [];
  for (let r = 0; r <= ROWS; r++) for (let c = 0; c <= COLS; c++) {
    const lat = +(lat0 + r * dLat).toFixed(3);
    if (Math.abs(lat) <= 85) pts.push({ lat, lon: +(lon0 + c * dLon).toFixed(3) });
  }
  if (!pts.length) return bad("That map area is not valid.");
  const wrap = (x: number) => +((((x + 180) % 360) + 360) % 360 - 180).toFixed(3);
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${pts.map((p) => p.lat)}&longitude=${pts.map((p) => wrap(p.lon))}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,cloud_cover,precipitation&daily=temperature_2m_max,temperature_2m_min,relative_humidity_2m_min,precipitation_sum,snowfall_sum,wind_gusts_10m_max,wind_speed_10m_max&forecast_days=1&timezone=GMT`;
    const cells = await getJson<Cell[]>("Open-Meteo", url, { revalidate: 1800, timeoutMs: 12000 });
    return Response.json(
      {
        dLat,
        dLon,
        fetchedAt: Date.now(),
        points: cells.map((c, i) => {
          const d = (k: string) => c.daily[k]?.[0] ?? 0;
          return {
            ...pts[i],
            temp: c.current.temperature_2m,
            wind: c.current.wind_speed_10m,
            dir: c.current.wind_direction_10m,
            cloud: c.current.cloud_cover,
            rain: d("precipitation_sum"),
            risk: scoreGridCell({ lat: pts[i].lat, rain: d("precipitation_sum"), gust: d("wind_gusts_10m_max"), tmax: d("temperature_2m_max"), rh: d("relative_humidity_2m_min"), tmin: d("temperature_2m_min"), wind: d("wind_speed_10m_max"), snow: d("snowfall_sum") }),
          };
        }),
      },
      { headers: { "cache-control": "public, max-age=600, s-maxage=1800" } },
    );
  } catch (err) {
    return fail(err);
  }
}
