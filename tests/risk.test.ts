import { describe, expect, it } from "vitest";
import { assess, heatIndex, levelOf, scoreOf, windChill } from "@/lib/risk/engine";
import { NEUTRAL, PRESETS, simulate } from "@/lib/risk/simulate";
import { factorDefs } from "@/lib/risk/thresholds";
import { bundle, T0 } from "./helpers";

const run = (b: ReturnType<typeof bundle>) => assess(b, { from: T0 });
const hazard = (b: ReturnType<typeof bundle>, id: string) => run(b).hazards.find((h) => h.id === id)!;

describe("scoring", () => {
  it("reaches 25, 50 and 75 exactly at the thresholds, rising and falling", () => {
    const rain = { t: [15, 25, 40] as [number, number, number], zero: 0 };
    expect([0, 15, 25, 40, 55, 999].map((v) => scoreOf(v, rain))).toEqual([0, 25, 50, 75, 100, 100]);
    const chill = { t: [-10, -28, -40] as [number, number, number], zero: 8 };
    expect([20, -10, -28, -40, -90].map((v) => scoreOf(v, chill))).toEqual([0, 25, 50, 75, 100]);
  });
  it("never decreases as any factor gets worse", () => {
    for (const d of Object.values(factorDefs(10))) {
      const dir = d.t[0] >= d.zero ? 1 : -1;
      const span = Math.abs(d.t[2] - d.zero) * 1.5;
      let prev = -1;
      for (let i = 0; i <= 60; i++) {
        const s = scoreOf(d.zero + dir * span * (i / 60), d);
        expect(s).toBeGreaterThanOrEqual(prev);
        prev = s;
      }
    }
  });
  it("maps scores to levels", () => {
    expect([0, 24.9, 25, 49.9, 50, 75, 100].map(levelOf)).toEqual(["LOW", "LOW", "MODERATE", "MODERATE", "HIGH", "EXTREME", "EXTREME"]);
  });
});

describe("derived indices match published tables", () => {
  it("NWS heat index: 90F at 70% is 105-106F, 100F at 50% is 118F", () => {
    const f = (t: number, rh: number) => heatIndex((t - 32) / 1.8, rh) * 1.8 + 32;
    expect(f(90, 70)).toBeCloseTo(105.9, 0);
    expect(f(100, 50)).toBeGreaterThan(117);
    expect(f(100, 50)).toBeLessThan(119.5);
  });
  it("wind chill: -20C at 30 km/h is about -33C, and is not applied when warm", () => {
    expect(windChill(-20, 30)).toBeCloseTo(-33, 0);
    expect(windChill(15, 60)).toBe(15);
  });
});

describe("assess", () => {
  it("is low in quiet weather", () => expect(run(bundle()).level).toBe("LOW"));

  it("uses rain from the previous day in the 24-hour total", () => {
    // 2 mm/h for the 20 hours before now is 40 mm: moderate in the DWD set although no rain is ahead.
    const r = hazard(bundle({}, (i) => ({ precip: i >= -20 && i < 0 ? 2 : 0 })), "rain");
    expect(r.level).toBe("MODERATE");
    expect(r.driver?.key).toBe("rain24h");
  });

  it("applies the regional rain set", () => {
    const wet = (i: number) => ({ precip: i >= 0 && i < 24 ? 3.75 : 0 }); // 90 mm in 24 h
    expect(hazard(bundle({ lat: 50 }, wet), "rain").level).toBe("EXTREME");
    expect(hazard(bundle({ lat: 22 }, wet), "rain").level).toBe("MODERATE");
  });

  it("does not turn storm energy alone into a storm warning", () => {
    expect(hazard(bundle({}, () => ({ cape: 5000, precipProb: 5 })), "thunderstorm").level).toBe("LOW");
    expect(hazard(bundle({}, () => ({ cape: 5000, precipProb: 80 })), "thunderstorm").level).toBe("MODERATE");
    expect(hazard(bundle({}, () => ({ cape: 500, code: 95 })), "thunderstorm").level).toBe("MODERATE");
    expect(hazard(bundle({}, () => ({ cape: 3000, code: 95 })), "thunderstorm").level).toBe("HIGH");
    expect(hazard(bundle({}, () => ({ cape: 3000, code: 99 })), "thunderstorm").level).toBe("EXTREME");
  });

  it("marks hazards unavailable instead of low when inputs are missing", () => {
    const b = bundle({ cyclones: null }, () => ({ aqi: null, visibility: null }));
    for (const id of ["air", "fog", "cyclone"]) expect(hazard(b, id).available).toBe(false);
    expect(hazard(bundle(), "cyclone").available).toBe(true);
  });

  it("rates a river against its own return levels", () => {
    const river = { days: [{ epoch: T0 - 86400000, discharge: 900 }], levels: { rp2: 500, rp5: 800, rp20: 1200, years: 25 } };
    expect(hazard(bundle({ river }), "flood").level).toBe("HIGH");
  });

  it("reports the span at the peak level", () => {
    const w = hazard(bundle({}, (i) => ({ gust: i >= 10 && i < 14 ? 110 : 20 })), "wind");
    expect(w.level).toBe("HIGH");
    expect((w.start - T0) / 3600000).toBe(10);
    expect((w.end - T0) / 3600000).toBe(14);
  });

  it("raises risk for a nearby cyclone within the next day", () => {
    const c = { id: "1", name: "X", lat: 0, lon: 0, distanceKm: 150, alertLevel: "Red", severity: "", url: "", updated: "" };
    expect(hazard(bundle({ cyclones: [c] }), "cyclone").level).toBe("EXTREME");
  });
});

describe("simulate", () => {
  it("adds exactly the requested rain, tags the output and leaves the input alone", () => {
    const b = bundle();
    const s = simulate(b, { ...NEUTRAL, rainAdd: 180 }, T0);
    expect(s.kind).toBe("hypothetical");
    expect(s.hours.reduce((a, h) => a + h.precip, 0)).toBeCloseTo(180, 5);
    expect(b.hours.every((h) => h.precip === 0)).toBe(true);
  });
  it("neutral scenario does not change the score", () => {
    const b = bundle({}, (i) => ({ gust: 40 + (i % 7) }));
    expect(run(simulate(b, NEUTRAL, T0)).score).toBe(run(b).score);
  });
  it("every storm preset reaches at least High from calm summer weather", () => {
    for (const p of PRESETS.filter((x) => x.id === "cloudburst" || x.id === "cyclone")) {
      expect(["HIGH", "EXTREME"]).toContain(run(simulate(bundle(), p.s, T0)).level);
    }
  });
});
