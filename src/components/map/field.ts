export interface GridPoint { lat: number; lon: number; temp: number; wind: number; dir: number; cloud: number; rain: number; risk: { score: number; hazard: string } }
export interface Grid { dLat: number; dLon: number; fetchedAt: number; points: GridPoint[] }
export type FieldKey = "temp" | "rainfall" | "cloud" | "risk";

type Stop = [number, [number, number, number, number]];
/** Diverging for temperature around a neutral 16°C, single-hue ramps for amounts, level colours for risk. */
export const RAMPS: Record<FieldKey, Stop[]> = {
  temp: [[-25, [22, 72, 170, 205]], [0, [51, 140, 237, 180]], [16, [96, 108, 122, 120]], [30, [231, 118, 52, 180]], [44, [205, 40, 44, 215]]],
  rainfall: [[0, [51, 140, 237, 0]], [1, [51, 140, 237, 70]], [15, [51, 140, 237, 160]], [65, [157, 200, 247, 210]], [150, [234, 243, 251, 235]]],
  cloud: [[0, [200, 215, 230, 0]], [100, [200, 215, 230, 190]]],
  risk: [[0, [34, 197, 94, 0]], [20, [34, 197, 94, 40]], [25, [251, 191, 36, 130]], [50, [251, 146, 60, 165]], [75, [239, 68, 68, 195]], [100, [239, 68, 68, 225]]],
};
const VALUE: Record<FieldKey, (p: GridPoint) => number> = { temp: (p) => p.temp, rainfall: (p) => p.rain, cloud: (p) => p.cloud, risk: (p) => p.risk.score };

export function colorAt(ramp: Stop[], v: number): [number, number, number, number] {
  if (v <= ramp[0][0]) return ramp[0][1];
  for (let i = 1; i < ramp.length; i++) {
    if (v <= ramp[i][0]) {
      const [a, ca] = ramp[i - 1];
      const [b, cb] = ramp[i];
      const k = (v - a) / (b - a);
      return ca.map((c, j) => c + (cb[j] - c) * k) as [number, number, number, number];
    }
  }
  return ramp.at(-1)![1];
}
export const cssGradient = (k: FieldKey) => {
  const r = RAMPS[k];
  const span = r.at(-1)![0] - r[0][0];
  return `linear-gradient(90deg, ${r.map(([v, c]) => `rgb(${c[0]} ${c[1]} ${c[2]} / ${(c[3] / 255).toFixed(2)}) ${(((v - r[0][0]) / span) * 100).toFixed(0)}%`).join(", ")})`;
};

const merc = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const unmerc = (y: number) => (Math.atan(Math.exp(y)) * 360) / Math.PI - 90;

/** Paints the sampled grid as a smooth field, interpolating in Mercator so it lines up with the tiles. */
export function paintField(grid: Grid, key: FieldKey): { url: string; bounds: [[number, number], [number, number]] } | null {
  const lats = [...new Set(grid.points.map((p) => p.lat))].sort((a, b) => a - b);
  const lons = [...new Set(grid.points.map((p) => p.lon))].sort((a, b) => a - b);
  if (lats.length < 2 || lons.length < 2) return null;
  const at = new Map(grid.points.map((p) => [`${p.lat},${p.lon}`, VALUE[key](p)]));
  const table = lats.map((la) => lons.map((lo) => at.get(`${la},${lo}`) ?? 0));
  const S = 160;
  const cv = document.createElement("canvas");
  cv.width = cv.height = S;
  const g = cv.getContext("2d")!;
  const img = g.createImageData(S, S);
  const top = merc(lats.at(-1)!);
  const bottom = merc(lats[0]);
  for (let y = 0; y < S; y++) {
    const lat = unmerc(top + ((bottom - top) * (y + 0.5)) / S);
    let r = lats.findIndex((v) => v > lat) - 1;
    if (r < 0) r = lat <= lats[0] ? 0 : lats.length - 2;
    const fy = (lat - lats[r]) / (lats[r + 1] - lats[r]);
    for (let x = 0; x < S; x++) {
      const cx = ((x + 0.5) / S) * (lons.length - 1);
      const c = Math.min(lons.length - 2, Math.floor(cx));
      const fx = cx - c;
      const v = table[r][c] * (1 - fx) * (1 - fy) + table[r][c + 1] * fx * (1 - fy) + table[r + 1][c] * (1 - fx) * fy + table[r + 1][c + 1] * fx * fy;
      img.data.set(colorAt(RAMPS[key], v), (y * S + x) * 4);
    }
  }
  g.putImageData(img, 0, 0);
  return { url: cv.toDataURL(), bounds: [[lats[0], lons[0]], [lats.at(-1)!, lons.at(-1)!]] };
}
