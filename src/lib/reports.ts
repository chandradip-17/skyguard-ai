import type { Report } from "./store";
import { assess, type HazardAssessment } from "./risk/engine";
import type { HazardId } from "./risk/thresholds";
import type { Place, WeatherBundle } from "./weather/types";

export const CATEGORIES: { id: string; label: string; hazards: HazardId[] }[] = [
  { id: "flood", label: "Flooding", hazards: ["flood", "rain"] },
  { id: "rain", label: "Heavy rain or hail", hazards: ["rain", "thunderstorm"] },
  { id: "storm", label: "Storm or wind damage", hazards: ["wind", "thunderstorm", "cyclone"] },
  { id: "lightning", label: "Lightning", hazards: ["thunderstorm"] },
  { id: "landslide", label: "Landslide", hazards: ["rain", "flood"] },
  { id: "road", label: "Blocked road", hazards: ["rain", "flood", "wind", "snow"] },
  { id: "power", label: "Power cut", hazards: ["wind", "thunderstorm", "snow", "heat"] },
  { id: "heat", label: "Extreme heat", hazards: ["heat"] },
  { id: "snow", label: "Snow or ice", hazards: ["snow", "cold"] },
  { id: "fog", label: "Fog", hazards: ["fog"] },
  { id: "air", label: "Smoke or bad air", hazards: ["air"] },
];
export const categoryLabel = (id: string) => CATEGORIES.find((c) => c.id === id)?.label ?? "Other";
export const CONFIRMATIONS_NEEDED = 3;
/** About 1 km. Exact positions never leave the form. */
export const coarse = (v: number) => Math.round(v * 100) / 100;

const HOUR = 3600000;

/** Does the weather model show anything like this at that time and place? A mismatch is a hint, never a verdict. */
export function consistency(r: Pick<Report, "category" | "createdAt">, b: WeatherBundle): { state: "match" | "weak" | "unknown"; hazard?: HazardAssessment } {
  const at = Date.parse(r.createdAt);
  const cat = CATEGORIES.find((c) => c.id === r.category);
  const first = b.hours[0]?.epoch;
  if (!cat || first === undefined || at - 3 * HOUR < first || at > b.hours.at(-1)!.epoch) return { state: "unknown" };
  const seen = assess(b, { from: at - 3 * HOUR, horizonHours: 6 }).hazards.filter((h) => h.available && cat.hazards.includes(h.id)).sort((x, y) => y.score - x.score)[0];
  if (!seen) return { state: "unknown" };
  return { state: seen.score >= 25 ? "match" : "weak", hazard: seen };
}

const DEMO = [
  { category: "flood", dLat: 0.03, dLon: -0.02, mins: 25, confirmations: 4, status: "corroborated", description: "Knee-deep water at the underpass. Buses are turning back." },
  { category: "storm", dLat: -0.04, dLon: 0.03, mins: 70, confirmations: 1, status: "unverified", description: "A large branch is down across one lane near the market." },
  { category: "power", dLat: 0.01, dLon: 0.05, mins: 130, confirmations: 6, status: "verified", description: "The whole block has had no power since the thunder started." },
  { category: "air", dLat: -0.02, dLon: -0.05, mins: 190, confirmations: 0, status: "unverified", description: "Thick smoke smell since early morning, hard to see across the park." },
] as const;

/** Invented reports around the chosen place. Always shown with a demo label and never saved or uploaded. */
export const demoReports = (p: Place, now: number): Report[] =>
  DEMO.map((d, i) => ({ id: `demo-${i}`, category: d.category, description: d.description, lat: coarse(p.lat + d.dLat), lon: coarse(p.lon + d.dLon), area: p.name, createdAt: new Date(now - d.mins * 60000).toISOString(), status: d.status, confirmations: d.confirmations, origin: "demo" }));

/** Shrinks a photo in the browser. Redrawing it also drops EXIF data such as the exact GPS position. */
export async function shrink(file: File, max: number, quality: number): Promise<Blob> {
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("Choose a JPEG, PNG or WebP image.");
  if (file.size > 15e6) throw new Error("This image is over 15 MB. Choose a smaller one.");
  const bmp = await createImageBitmap(file).catch(() => { throw new Error("This image could not be read. Try another one."); });
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const cv = document.createElement("canvas");
  cv.width = Math.round(bmp.width * k);
  cv.height = Math.round(bmp.height * k);
  cv.getContext("2d")!.drawImage(bmp, 0, 0, cv.width, cv.height);
  bmp.close();
  return new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error("This image could not be processed."))), "image/jpeg", quality));
}
export const toDataUrl = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(new Error("This image could not be read.")); r.readAsDataURL(b); });
