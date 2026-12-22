import type { Key, T } from "../i18n";
import type { Fmt } from "../weather/units";
import type { HazardAssessment } from "./engine";
import { levelIndex } from "./engine";
import type { FactorDef, Quantity } from "./thresholds";

export function formatQuantity(q: Quantity, v: number, f: Fmt): string {
  switch (q) {
    case "rain": return f.rain(v);
    case "wind": return f.wind(v);
    case "temp": return f.temp(v);
    case "snow": return f.snow(v);
    case "cape": return `${f.num(v)} J/kg`;
    case "discharge": return `${f.num(v, v < 10 ? 1 : 0)} m³/s`;
    case "distance": return f.distance(v);
    default: return f.num(v);
  }
}

/** Cyclone distances are stored in km, visibility in metres. */
const scale = (r: { key?: string }, v: number) => (r.key === "cycloneKm" ? v * 1000 : v);
export const factorValue = (r: FactorDef & { key?: string }, v: number, f: Fmt) => formatQuantity(r.quantity, scale(r, v), f);

const LOW_IS_BAD = new Set<string>(["visibility", "minTemp", "windChill", "cycloneKm"]);

/** One sentence that names the variable, its value, the time and the threshold it crossed. */
export function explain(h: HazardAssessment, t: T, f: Fmt): string {
  const d = h.driver;
  if (!d) return t("reason.none");
  const time = f.when(d.epoch);
  if (d.key === "storm") return d.value > 0 ? t("reason.storm", { time }) : t("reason.none");
  if (d.key === "cycloneKm" && d.value >= d.zero) return t("reason.none");
  const i = levelIndex(h.level);
  const factor = t(`factor.${d.key}` as Key);
  const value = factorValue(d, d.value, f);
  if (i === 0) return d.score === 0 && h.id !== "air" ? t("reason.none") : t(LOW_IS_BAD.has(d.key) ? "reason.lowest" : "reason.low", { factor, value, threshold: factorValue(d, d.t[0], f) });
  return t("reason.active", { factor, value, time, level: t(`level.${h.level}`), threshold: factorValue(d, d.t[i - 1], f) });
}

export const precautions = (h: HazardAssessment, t: T) => ([1, 2, 3] as const).map((n) => t(`prec.${h.id}.${n}` as Key));
