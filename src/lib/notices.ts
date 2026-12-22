import type { Key, T } from "./i18n";
import { levelIndex, type RiskReport } from "./risk/engine";
import { explain } from "./risk/explain";
import type { Notice, NoticeKind, Snapshot } from "./store";
import type { Place, WeatherBundle } from "./weather/types";
import type { Fmt } from "./weather/units";

const KIND_OF: Partial<Record<string, NoticeKind>> = { rain: "rain", flood: "rain", heat: "heat" };

export function snapshot(b: WeatherBundle, r: RiskReport, f: Fmt): Snapshot | null {
  const d = b.days[1];
  if (!d) return null;
  return {
    at: b.fetchedAt, tmaxTomorrow: d.tmax, rainTomorrow: d.precip, dayKey: f.dayKey(d.epoch),
    levels: Object.fromEntries(r.hazards.filter((h) => h.available).map((h) => [h.id, h.level])),
  };
}

/** Compares a fresh forecast with the last one and returns what is worth telling the user. */
export function diff(place: Place, b: WeatherBundle, r: RiskReport, prev: Snapshot | undefined, isCurrent: boolean, t: T, f: Fmt): Notice[] {
  const next = snapshot(b, r, f);
  if (!next) return [];
  const out: Notice[] = [];
  const add = (kind: NoticeKind, key: string, title: string, body: string, level?: Notice["level"]) =>
    out.push({ id: `${place.id}:${key}:${next.at}`, kind: isCurrent ? kind : "saved", title, body, at: next.at, read: false, placeId: place.id, place: place.name, level });

  for (const h of r.hazards) {
    if (!h.available) continue;
    const was = prev?.levels[h.id];
    const now = levelIndex(h.level);
    if (now >= 1 && (was === undefined ? now >= 2 || isCurrent : now > levelIndex(was))) {
      add(KIND_OF[h.id] ?? "severe", h.id, `${t(`hazard.${h.id}` as Key)}: ${t(`level.${h.level}`)}`, explain(h, t, f), h.level);
    } else if (was && levelIndex(was) >= 2 && now < levelIndex(was)) {
      add("forecast", `${h.id}-down`, `${t(`hazard.${h.id}` as Key)} risk is lower`, `It was ${t(`level.${was}`).toLowerCase()} in the previous forecast and is now ${t(`level.${h.level}`).toLowerCase()}.`, h.level);
    }
  }
  const today = b.days[0];
  const tomorrow = b.days[1];
  if (!prev || prev.dayKey !== next.dayKey) {
    const jump = tomorrow.tmax - today.tmax;
    if (Math.abs(jump) >= 7) add("temperature", "jump", jump > 0 ? "Much warmer tomorrow" : "Much colder tomorrow", `The high goes from ${f.temp(today.tmax)} today to ${f.temp(tomorrow.tmax)} tomorrow.`);
  } else {
    if (Math.abs(next.tmaxTomorrow - prev.tmaxTomorrow) >= 4) add("forecast", "temp-revision", "Tomorrow's temperature forecast changed", `The high is now ${f.temp(next.tmaxTomorrow)}. It was ${f.temp(prev.tmaxTomorrow)}.`);
    if (Math.abs(next.rainTomorrow - prev.rainTomorrow) >= 10) add("forecast", "rain-revision", "Tomorrow's rain forecast changed", `About ${f.rain(next.rainTomorrow)} is now forecast. It was ${f.rain(prev.rainTomorrow)}.`);
  }
  return out;
}
