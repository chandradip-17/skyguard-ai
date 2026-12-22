import { describe, expect, it } from "vitest";
import { parseIst } from "@/lib/server/alerts";
import { summarise, trend } from "@/lib/server/climate";
import { gumbel, parseHours, toEpoch } from "@/lib/server/weather";

describe("time handling", () => {
  it("turns local time plus offset into the right instant", () => {
    expect(new Date(toEpoch("2026-12-22T05:30", 19800)).toISOString()).toBe("2026-12-22T00:00:00.000Z");
  });
  it("parses NDMA timestamps as Indian time", () => {
    expect(parseIst("Tue Dec 22 17:30:00 IST 2026")).toBe("2026-12-22T12:00:00.000Z");
    expect(parseIst("garbage")).toBeNull();
  });
});

describe("parsing", () => {
  it("skips hours with no temperature and keeps gaps as null, not zero", () => {
    const om = {
      utc_offset_seconds: 0,
      hourly: { time: ["2026-01-01T00:00", "2026-01-01T01:00"], temperature_2m: [5, null], visibility: [null, null] },
    } as unknown as Parameters<typeof parseHours>[0];
    const h = parseHours(om);
    expect(h).toHaveLength(1);
    expect(h[0].visibility).toBeNull();
    expect(h[0].aqi).toBeNull();
  });
});

describe("statistics", () => {
  it("Gumbel return levels rise with the period and match the closed form", () => {
    const xs = Array.from({ length: 25 }, (_, i) => 100 + i * 10);
    const [a, b, c] = [2, 5, 20].map((t) => gumbel(xs, t));
    expect(a).toBeLessThan(b);
    expect(b).toBeLessThan(c);
    const mean = 220;
    const sd = Math.sqrt(xs.reduce((s, x) => s + (x - mean) ** 2, 0) / 24);
    expect(a).toBeCloseTo(mean - 0.1643 * sd, 0);
  });
  it("recovers a known trend", () => {
    const xs = Array.from({ length: 40 }, (_, i) => 1981 + i);
    const t = trend(xs, xs.map((x) => 20 + (x - 1981) * 0.02));
    expect(t.perDecade).toBeCloseTo(0.2, 6);
  });
  it("ignores NASA fill values and incomplete years", () => {
    const T: Record<string, number> = {}, R: Record<string, number> = {};
    for (let y = 1991; y <= 2021; y++) for (let d = 0; d < 365; d++) {
      const k = new Date(Date.UTC(y, 0, 1 + d)).toISOString().slice(0, 10).replaceAll("-", "");
      T[k] = y === 2021 && d > 100 ? -999 : 10; R[k] = 2;
    }
    const s = summarise({ T2M: T, T2M_MAX: T, T2M_MIN: T, PRECTOTCORR: R }, 2020);
    expect(s.years.at(-1)?.year).toBe(2020);
    expect(s.baseline.mean).toBe(10);
    expect(s.baseline.rain).toBe(730);
  });
});
