export type Condition =
  | "clear" | "mostlyClear" | "partlyCloudy" | "overcast" | "fog" | "drizzle"
  | "rain" | "heavyRain" | "freezingRain" | "snow" | "heavySnow" | "showers" | "thunder" | "hail";

/** WMO weather interpretation codes (WW), as published by Open-Meteo. */
export function condition(code: number): Condition {
  if (code === 0) return "clear";
  if (code === 1) return "mostlyClear";
  if (code === 2) return "partlyCloudy";
  if (code === 3) return "overcast";
  if (code === 45 || code === 48) return "fog";
  if (code >= 51 && code <= 55) return "drizzle";
  if (code === 56 || code === 57 || code === 66 || code === 67) return "freezingRain";
  if (code === 61 || code === 63) return "rain";
  if (code === 65 || code === 82) return "heavyRain";
  if (code === 71 || code === 73 || code === 77 || code === 85) return "snow";
  if (code === 75 || code === 86) return "heavySnow";
  if (code === 80 || code === 81) return "showers";
  if (code === 95) return "thunder";
  if (code === 96 || code === 99) return "hail";
  return "overcast";
}

export const isThunder = (code: number) => code >= 95 && code <= 99;
export const isHail = (code: number) => code === 96 || code === 99;

export function skyKind(code: number): "none" | "rain" | "snow" | "fog" {
  const c = condition(code);
  if (c === "fog") return "fog";
  if (c === "snow" || c === "heavySnow") return "snow";
  if (["drizzle", "rain", "heavyRain", "freezingRain", "showers", "thunder", "hail"].includes(c)) return "rain";
  return "none";
}

const POINTS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
export const compass = (deg: number) => POINTS[Math.round((((deg % 360) + 360) % 360) / 22.5) % 16];

export function aqiBand(aqi: number): string {
  if (aqi <= 50) return "Good";
  if (aqi <= 100) return "Moderate";
  if (aqi <= 150) return "Unhealthy for sensitive groups";
  if (aqi <= 200) return "Unhealthy";
  if (aqi <= 300) return "Very unhealthy";
  return "Hazardous";
}

export function uvBand(uv: number): string {
  if (uv < 3) return "Low";
  if (uv < 6) return "Moderate";
  if (uv < 8) return "High";
  if (uv < 11) return "Very high";
  return "Extreme";
}
