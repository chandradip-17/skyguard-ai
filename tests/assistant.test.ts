import { describe, expect, it } from "vitest";
import { buildAdvice, longestWindow, PROFILES } from "@/lib/advice/advice";
import { groundingJson, type Grounding } from "@/lib/ai/context";
import { detectIntent, ruleAnswer } from "@/lib/ai/rules";
import { DICTS, LANGS, translator, type Key } from "@/lib/i18n";
import { assess } from "@/lib/risk/engine";
import { formatter, METRIC } from "@/lib/weather/units";
import { bundle } from "./helpers";

const H = 3600000;
const now = Date.now();
const live = (hour: Parameters<typeof bundle>[1] = () => ({})) => {
  const b = bundle({}, hour);
  const shift = Math.floor(now / H) * H - b.hours[24].epoch;
  return { ...b, hours: b.hours.map((h) => ({ ...h, epoch: h.epoch + shift })), days: b.days.map((d, i) => ({ ...d, epoch: now + i * 86400000 })) };
};
const ground = (b = live()): Grounding => ({ place: "Testville", bundle: b, risk: assess(b), alerts: [], profile: "citizen", units: METRIC });

describe("translations", () => {
  it("keep exactly the same placeholders in every language", () => {
    const slots = (s: string) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join();
    for (const l of LANGS) for (const k of Object.keys(DICTS.en) as Key[]) expect(slots(DICTS[l.id][k]), `${l.id} ${k}`).toBe(slots(DICTS.en[k]));
  });
  it("have no empty strings", () => {
    for (const l of LANGS) for (const v of Object.values(DICTS[l.id])) expect(v.trim().length).toBeGreaterThan(0);
  });
});

describe("intent detection", () => {
  it("routes each suggested question correctly in all five languages", () => {
    const want = { "q.umbrella": "umbrella", "q.commute": "commute", "q.travel": "travel", "q.farm": "farm", "q.heat": "heat", "q.day": "day" } as const;
    for (const l of LANGS) for (const [k, v] of Object.entries(want)) expect(detectIntent(DICTS[l.id][k as Key]), `${l.id} ${k}`).toBe(v);
  });
});

describe("rule answers", () => {
  it("fill every placeholder for every intent, profile and language", () => {
    const wet = live((i) => ({ precip: 6, precipProb: 90, code: 95, cape: 2600, gust: 70, visibility: 400, aqi: 220, temp: 34 + (i % 3), rh: 70 }));
    for (const b of [live(), wet]) for (const l of LANGS) {
      for (const q of ["umbrella", "commute", "travel", "farm", "heat", "aqi", "wear", "outdoor", "tomorrow", "checklist", "risk", "hello"]) {
        const a = ruleAnswer(q, l.id, ground(b));
        expect(a.length).toBeGreaterThan(10);
        expect(a).not.toMatch(/\{\w+\}|undefined|NaN/);
      }
      const f = formatter(METRIC, l.locale, "UTC");
      for (const p of PROFILES) for (const a of buildAdvice(b, assess(b), p, translator(l.id), f)) expect(a.text).not.toMatch(/\{\w+\}|undefined|NaN/);
    }
  });
  it("puts an official warning first, even when the model shows calm weather", () => {
    const alert = { id: "1", event: "Very Dense Fog", headline: "", severity: "Extreme" as const, area: "", issuer: "State SDMA", starts: null, ends: null, url: "", relevance: "here" as const, source: "x" };
    for (const q of ["Is it safe to travel today?", "umbrella", "hello"]) {
      expect(ruleAnswer(q, "en", { ...ground(), alerts: [alert] }).startsWith("**Official warning:**")).toBe(true);
    }
  });
  it("always adds the not-official note when it reports a risk", () => {
    const b = live(() => ({ gust: 120 }));
    expect(ruleAnswer("any danger?", "en", ground(b))).toContain("not an official warning");
  });
});

describe("advice", () => {
  const f = formatter(METRIC, "en-GB", "UTC");
  const get = (b: ReturnType<typeof live>, p: (typeof PROFILES)[number], id: string) => buildAdvice(b, assess(b), p, translator("en"), f).find((a) => a.id === id);
  it("changes the umbrella verdict with the rain chance", () => {
    expect(get(live(() => ({ precipProb: 10 })), "citizen", "umbrella")?.verdict).toBe("good");
    expect(get(live(() => ({ precipProb: 80 })), "citizen", "umbrella")?.verdict).toBe("care");
  });
  it("tells farmers to skip irrigation when rain covers the demand", () => {
    const b = live();
    expect(get(b, "farmer", "irrigation")?.text).toContain("likely needed");
    expect(get({ ...b, days: b.days.map((d) => ({ ...d, precip: 10 })) }, "farmer", "irrigation")?.text).toContain("Skip");
  });
  it("finds the longest window", () => {
    const hs = live().hours;
    const ok = new Set([3, 4, 10, 11, 12, 13].map((i) => hs[i].epoch));
    expect(longestWindow(hs, (h) => ok.has(h.epoch))?.start).toBe(hs[10].epoch);
    expect(longestWindow(hs, () => false)).toBeNull();
  });
});

describe("grounding", () => {
  it("says so when feeds are missing instead of leaving them out", () => {
    const g = { ...ground(live(() => ({ aqi: null }))), alerts: null };
    const j = groundingJson(g);
    expect(j).toContain("could not be checked");
    expect(j).toContain("not assessed");
    expect(j.length).toBeLessThan(16000);
  });
});

describe("units", () => {
  it("converts correctly and never prints minus zero", () => {
    const us = formatter({ temp: "F", wind: "mph", rain: "in", clock: "12" }, "en-US", "UTC");
    expect(us.temp(100)).toBe("212°F");
    expect(us.wind(100)).toBe("62 mph");
    expect(us.rain(25.4)).toBe("1 in");
    expect(formatter(METRIC, "en-GB", "UTC").temp(-0.3)).toBe("0°C");
  });
});
