import type { Key, T } from "../i18n";
import { heatIndex, type RiskReport } from "../risk/engine";
import { condition, isThunder } from "../weather/codes";
import type { Hour, WeatherBundle } from "../weather/types";
import type { Fmt } from "../weather/units";

export type Profile = "citizen" | "farmer" | "traveler" | "student";
export const PROFILES: Profile[] = ["citizen", "farmer", "traveler", "student"];
export type Verdict = "good" | "care" | "avoid" | "info";

export interface Advice { id: string; title: string; text: string; verdict: Verdict; rule: string }

const HOUR = 3600000;
const max = (hs: Hour[], pick: (h: Hour) => number) => hs.reduce((a, b) => (pick(b) > pick(a) ? b : a));
const min = (hs: Hour[], pick: (h: Hour) => number) => hs.reduce((a, b) => (pick(b) < pick(a) ? b : a));
const sum = (hs: Hour[], pick: (h: Hour) => number) => hs.reduce((a, h) => a + pick(h), 0);

export function ahead(b: WeatherBundle, hours: number, from = Date.now()) {
  const i = b.hours.findIndex((h) => h.epoch + HOUR > from);
  return i < 0 ? [] : b.hours.slice(i, i + hours);
}

/** Longest run of hours that pass a test. */
export function longestWindow(hs: Hour[], ok: (h: Hour) => boolean, atLeast = 2): { start: number; end: number } | null {
  let best: [number, number] = [0, 0];
  let s = -1;
  for (let i = 0; i <= hs.length; i++) {
    if (i < hs.length && ok(hs[i])) {
      if (s < 0) s = i;
    } else if (s >= 0) {
      if (i - s > best[1] - best[0]) best = [s, i];
      s = -1;
    }
  }
  return best[1] - best[0] >= atLeast ? { start: hs[best[0]].epoch, end: hs[best[1] - 1].epoch + HOUR } : null;
}

const dry = (h: Hour) => (h.precipProb ?? 0) < 35 && h.precip < 0.2;
const comfortable = (h: Hour) => {
  const hi = heatIndex(h.temp, h.rh);
  return h.isDay && dry(h) && h.gust < 45 && h.feels > 4 && hi < 34 && (h.uv ?? 0) < 8 && (h.aqi ?? 0) <= 150 && !isThunder(h.code);
};

export function buildAdvice(b: WeatherBundle, risk: RiskReport, profile: Profile, t: T, f: Fmt, from = Date.now()): Advice[] {
  const day = ahead(b, 24, from);
  if (day.length < 6) return [];
  const pct = (v: number) => `${f.num(Math.round(v))}%`;
  const out: Advice[] = [];
  const push = (id: string, key: Key, verdict: Verdict, vars: Record<string, string | number>, rule: string) =>
    out.push({ id, title: t(`title.${id}` as Key), text: t(key, vars), verdict, rule });

  const wettest = max(day, (h) => h.precipProb ?? 0);
  const prob = wettest.precipProb ?? 0;
  const mm = sum(day, (h) => h.precip);
  const hottest = max(day, (h) => heatIndex(h.temp, h.rh));
  const hi = heatIndex(hottest.temp, hottest.rh);
  const gust = max(day, (h) => h.gust).gust;
  const range = (w: { start: number; end: number }) => ({ start: f.when(w.start), end: f.time(w.end) });

  const umbrella = () => {
    const v = { prob: pct(prob), time: f.when(wettest.epoch), mm: f.rain(mm) };
    const rule = "Carry at 60% rain chance or 2 mm; consider at 30%";
    if (prob >= 60 || mm >= 2) push("umbrella", "umbrella.yes", "care", v, rule);
    else if (prob >= 30) push("umbrella", "umbrella.maybe", "info", v, rule);
    else push("umbrella", "umbrella.no", "good", v, rule);
  };
  const heat = () => {
    const v = { hi: f.temp(hi), time: f.when(hottest.epoch) };
    const rule = "NWS heat index: caution from 32.2°C, danger from 39.4°C";
    push("heat", hi >= 39.4 ? "heat.danger" : hi >= 32.2 ? "heat.caution" : "heat.ok", hi >= 39.4 ? "avoid" : hi >= 32.2 ? "care" : "good", v, rule);
  };
  const outdoor = () => {
    const w = longestWindow(day, comfortable);
    push("outdoor", w ? "outdoor.window" : "outdoor.none", w ? "good" : "care", w ? range(w) : {}, "Longest daylight run that is dry, with gusts under 45 km/h, UV under 8, AQI up to 150 and a comfortable temperature");
  };
  const visibility = () => {
    const known = day.filter((h) => h.visibility !== null);
    if (!known.length) return;
    const low = min(known, (h) => h.visibility!);
    const poor = low.visibility! < 1000;
    push("visibility", poor ? "visibility.low" : "visibility.ok", poor ? (low.visibility! < 200 ? "avoid" : "care") : "good", { vis: f.distance(low.visibility!), time: f.when(low.epoch) }, "Poor below 1 km, the WMO fog limit");
  };

  if (profile === "citizen") {
    const hs = day.filter((h) => h.isDay);
    const use = hs.length >= 3 ? hs : day;
    const feels = max(use, (h) => h.feels).feels;
    const low = min(use, (h) => h.feels).feels;
    const v = { feels: f.temp(feels), low: f.temp(low) };
    const key = low < 5 ? "clothing.cold" : low < 14 ? "clothing.cool" : feels >= 32 ? "clothing.hot" : feels >= 24 ? "clothing.warm" : "clothing.mild";
    push("clothing", key, "info", v, "Based on the daytime feels-like range");
    umbrella();
    heat();
    outdoor();
  }

  if (profile === "farmer") {
    const wet = b.days.slice(0, 7).filter((d) => d.precip >= 1).length;
    push("rain", "rain.outlook", "info", { mm: f.rain(b.days.slice(0, 7).reduce((a, d) => a + d.precip, 0)), days: f.num(wet) }, "A wet day has at least 1 mm");
    const three = b.days.slice(0, 3);
    if (three.every((d) => d.et0 !== null)) {
      const et = three.reduce((a, d) => a + d.et0!, 0);
      const r = three.reduce((a, d) => a + d.precip, 0);
      const key = r >= et ? "irrigation.skip" : r >= et * 0.4 ? "irrigation.reduce" : "irrigation.yes";
      push("irrigation", key, "info", { mm: f.rain(r), et: f.rain(et) }, "Compares 3-day rain with FAO-56 reference evapotranspiration. Soil moisture and crop stage are not known.");
    }
    const two = ahead(b, 48, from);
    const w = longestWindow(two, (h) => h.isDay && dry(h) && h.wind >= 3 && h.wind <= 15 && h.temp < 30, 2);
    push("spraying", w ? "spraying.window" : "spraying.none", w ? "good" : "care", w ? range(w) : {}, "Daylight, dry, wind 3 to 15 km/h, under 30°C. Always follow the product label.");
    const low = Math.min(...three.map((d) => d.tmin));
    const g = Math.max(...three.map((d) => d.gustMax));
    const r = Math.max(...three.map((d) => d.precip));
    if (low <= 2) push("protect", "protect.frost", "avoid", { low: f.temp(low) }, "Air temperature of 2°C or lower can mean ground frost");
    else if (g >= 60) push("protect", "protect.wind", "care", { gust: f.wind(g) }, "Gusts of 60 km/h or more");
    else if (r >= 50) push("protect", "protect.rain", "care", { mm: f.rain(r) }, "50 mm or more in a day");
    else push("protect", "protect.ok", "good", {}, "Frost at 2°C, gusts at 60 km/h, rain at 50 mm a day");
    heat();
  }

  if (profile === "traveler") {
    const bad = risk.hazards.filter((h) => ["rain", "flood", "wind", "snow", "thunderstorm", "cyclone", "fog"].includes(h.id) && h.start < from + 24 * HOUR);
    const worst = Math.max(0, ...bad.map((h) => h.score));
    push("road", worst >= 50 ? "road.avoid" : worst >= 25 ? "road.caution" : "road.ok", worst >= 50 ? "avoid" : worst >= 25 ? "care" : "good", { gust: f.wind(gust), mm: f.rain(mm) }, "Follows the highest travel-related risk level in the next 24 hours");
    visibility();
    umbrella();
    outdoor();
  }

  if (profile === "student") {
    const next = (h0: number, h1: number) => ahead(b, 36, from).filter((h) => { const x = f.hourOfDay(h.epoch); return x >= h0 && x < h1; }).slice(0, h1 - h0);
    const am = next(7, 9);
    const pm = next(14, 17);
    if (am.length && pm.length) {
      const pa = Math.max(...am.map((h) => h.precipProb ?? 0));
      const pp = Math.max(...pm.map((h) => h.precipProb ?? 0));
      const wetTrip = pa >= 35 || pp >= 35;
      push("commute", wetTrip ? "commute.wet" : "commute.dry", wetTrip ? "care" : "good", { am: f.temp(am[0].temp), pm: f.temp(pm[0].temp), amp: pct(pa), pmp: pct(pp) }, "Next 07:00 to 09:00 and 14:00 to 17:00, local time");
    }
    umbrella();
    const top = risk.hazards.filter((h) => h.available && h.start < from + 24 * HOUR)[0];
    const why = top ? t(`hazard.${top.id}` as Key).toLowerCase() : "";
    const w = longestWindow(day, comfortable);
    if (top && top.score >= 50) push("sport", "sport.avoid", "avoid", { why }, "Any risk at High or above in the next 24 hours");
    else if (top && top.score >= 25) push("sport", "sport.caution", "care", { why }, "Any risk at Moderate in the next 24 hours");
    else if (w) push("sport", "sport.ok", "good", range(w), "Longest comfortable daylight window");
    else push("sport", "outdoor.none", "care", {}, "No comfortable daylight window");
    heat();
  }
  return out;
}

export function daySummary(b: WeatherBundle, place: string, t: T, f: Fmt, from = Date.now()): string {
  const day = ahead(b, 24, from);
  if (!day.length) return "";
  const worst = max(day, (h) => h.code).code;
  return t("chat.summary", {
    place, cond: t(`cond.${condition(worst)}`).toLowerCase(), low: f.temp(min(day, (h) => h.temp).temp), high: f.temp(max(day, (h) => h.temp).temp),
    prob: `${f.num(Math.max(...day.map((h) => h.precipProb ?? 0)))}%`, mm: f.rain(sum(day, (h) => h.precip)), gust: f.wind(max(day, (h) => h.gust).gust),
  });
}
