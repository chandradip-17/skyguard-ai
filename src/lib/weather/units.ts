export interface Units {
  temp: "C" | "F";
  wind: "kmh" | "ms" | "mph" | "kn";
  rain: "mm" | "in";
  clock: "24" | "12";
}

export const METRIC: Units = { temp: "C", wind: "kmh", rain: "mm", clock: "24" };

const WIND = { kmh: [1, "km/h"], ms: [1 / 3.6, "m/s"], mph: [0.621371, "mph"], kn: [0.539957, "kn"] } as const;

export function formatter(units: Units, locale: string, timezone: string) {
  const num = (v: number, digits = 0) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: digits, minimumFractionDigits: 0 }).format(v === 0 ? 0 : v);
  /** Unrounded, for charts and averages. */
  const tempExact = (c: number) => (units.temp === "F" ? c * 1.8 + 32 : c);
  const tempValue = (c: number) => {
    const v = Math.round(tempExact(c));
    return v === 0 ? 0 : v; // avoid "-0"
  };
  const windValue = (kmh: number) => kmh * WIND[units.wind][0];
  const rainValue = (mm: number) => (units.rain === "in" ? mm / 25.4 : mm);
  const date = (epoch: number, opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { timeZone: timezone, ...opts }).format(epoch);
  const hour12 = units.clock === "12";
  return {
    num,
    tempValue,
    tempExact,
    windValue,
    rainValue,
    tempUnit: `°${units.temp}`,
    windUnit: WIND[units.wind][1] as string,
    rainUnit: units.rain as string,
    deg: (c: number) => `${num(tempValue(c))}°`,
    temp: (c: number) => `${num(tempValue(c))}°${units.temp}`,
    wind: (k: number) => `${num(windValue(k))} ${WIND[units.wind][1]}`,
    rain: (mm: number) => `${num(rainValue(mm), units.rain === "in" ? 2 : 1)} ${units.rain}`,
    /** Snowfall arrives in centimetres. */
    snow: (cm: number) => (units.rain === "in" ? `${num(cm / 2.54, 1)} in` : `${num(cm, 1)} cm`),
    distance: (m: number) =>
      units.wind === "mph" ? `${num(m / 1609.34, 1)} mi` : m < 1000 ? `${num(m)} m` : `${num(m / 1000, 1)} km`,
    time: (e: number) => date(e, { hour: "numeric", minute: "2-digit", hour12 }),
    hour: (e: number) => date(e, { hour: hour12 ? "numeric" : "2-digit", hour12 }),
    weekday: (e: number) => date(e, { weekday: "short" }),
    dayLong: (e: number) => date(e, { weekday: "long", day: "numeric", month: "short" }),
    when: (e: number) => date(e, { weekday: "short", hour: "numeric", minute: "2-digit", hour12 }),
    dateTime: (e: number) => date(e, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12 }),
    hourOfDay: (e: number) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", hourCycle: "h23" }).format(e)),
    dayKey: (e: number) => new Intl.DateTimeFormat("en-CA", { timeZone: timezone }).format(e),
  };
}

export type Fmt = ReturnType<typeof formatter>;
