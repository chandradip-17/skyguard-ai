/**
 * Every number the risk engine compares against lives here, with where it came from.
 * `t` holds the entry values for MODERATE, HIGH and EXTREME. `zero` is where the 0-100 score starts.
 * `official: false` marks a SKYGUARD heuristic: a documented choice, not a published criterion.
 */
export type HazardId =
  | "rain" | "flood" | "thunderstorm" | "wind" | "cyclone" | "heat" | "cold" | "snow" | "fog" | "air";

export const HAZARDS: HazardId[] = ["rain", "flood", "thunderstorm", "wind", "cyclone", "heat", "cold", "snow", "fog", "air"];

export type Quantity = "rain" | "wind" | "temp" | "snow" | "distance" | "index" | "cape" | "discharge" | "flag";

export interface FactorDef {
  label: string;
  quantity: Quantity;
  t: [number, number, number];
  zero: number;
  source: string;
  url: string;
  official: boolean;
}

export type FactorKey =
  | "rain1h" | "rain24h" | "pluvial" | "river" | "storm" | "cape" | "gust" | "cycloneKm"
  | "heatIndex" | "windChill" | "minTemp" | "snow24h" | "visibility" | "aqi";

const DWD = { source: "DWD warning criteria, levels 2 to 4", url: "https://www.dwd.de/DE/wetter/warnungen_aktuell/kriterien/warnkriterien.html" };
const IMD = { source: "IMD rainfall categories: heavy, very heavy, extremely heavy", url: "https://rsmcnewdelhi.imd.gov.in/uploads/archive/21/21_28c632_PRESS%20RELEASE%20dated%2024%20Oct%202023.pdf" };

/** Tropical and subtropical places get IMD daily-rain categories; elsewhere uses DWD. */
export const isWarmClimate = (lat: number) => Math.abs(lat) < 35;

export function factorDefs(lat: number, river?: { rp2: number; rp5: number; rp20: number } | null): Record<FactorKey, FactorDef> {
  const warm = isWarmClimate(lat);
  return {
    rain1h: { label: "Rain in one hour", quantity: "rain", t: [15, 25, 40], zero: 0, ...DWD, official: true },
    rain24h: warm
      ? { label: "Rain in 24 hours", quantity: "rain", t: [64.5, 115.6, 204.5], zero: 0, ...IMD, official: true }
      : { label: "Rain in 24 hours", quantity: "rain", t: [30, 50, 80], zero: 0, ...DWD, official: true },
    pluvial: {
      label: "24-hour rain as a surface-flood signal",
      quantity: "rain",
      t: warm ? [115.6, 204.5, 307] : [50, 80, 120],
      zero: 0,
      source: "SKYGUARD heuristic: flood risk sits one step behind the rain category",
      url: "/settings#method",
      official: false,
    },
    river: {
      label: "River discharge against its own history",
      quantity: "discharge",
      t: river ? [river.rp2, river.rp5, river.rp20] : [1, 2, 3],
      zero: river ? river.rp2 * 0.5 : 0,
      source: "GloFAS 2, 5 and 20-year return periods, fitted from modelled annual maxima",
      url: "https://global-flood.emergency.copernicus.eu/",
      official: false,
    },
    storm: {
      label: "Thunderstorm in the weather code",
      quantity: "flag",
      t: [1, 2, 3],
      zero: 0,
      source: "WMO weather codes 95, 96 and 99",
      url: "https://open-meteo.com/en/docs",
      official: false,
    },
    cape: {
      label: "Storm energy (CAPE)",
      quantity: "cape",
      t: [1000, 2500, 4000],
      zero: 0,
      source: "US National Weather Service instability classes",
      url: "https://www.weather.gov/ilx/swop-severetopics-CAPE",
      official: true,
    },
    gust: { label: "Wind gust", quantity: "wind", t: [65, 105, 140], zero: 20, ...DWD, official: true },
    cycloneKm: {
      label: "Distance to an active tropical cyclone",
      quantity: "distance",
      t: [800, 400, 200],
      zero: 1500,
      source: "SKYGUARD proximity tiers; storm position from GDACS",
      url: "https://www.gdacs.org/",
      official: false,
    },
    heatIndex: {
      label: "Heat index",
      quantity: "temp",
      t: [32.2, 39.4, 51.7],
      zero: 24,
      source: "US National Weather Service heat index categories",
      url: "https://www.weather.gov/ama/heatindex",
      official: true,
    },
    windChill: {
      label: "Wind chill",
      quantity: "temp",
      t: [-10, -28, -40],
      zero: 8,
      source: "Environment Canada wind chill hazard classes",
      url: "https://www.canada.ca/en/services/environment/weather/severeweather/wind-chill-index.html",
      official: true,
    },
    minTemp: {
      label: "Low temperature in a warm climate",
      quantity: "temp",
      t: [5, 2, -4],
      zero: 14,
      source: "SKYGUARD heuristic for places where homes are rarely heated",
      url: "/settings#method",
      official: false,
    },
    snow24h: { label: "Snowfall in 24 hours", quantity: "snow", t: [15, 30, 40], zero: 0, ...DWD, official: true },
    visibility: {
      label: "Visibility",
      quantity: "distance",
      t: [1000, 200, 50],
      zero: 5000,
      source: "WMO fog definition (under 1 km); 200 m and 50 m are the common dense and very dense fog limits",
      url: "https://cloudatlas.wmo.int/en/fog.html",
      official: true,
    },
    aqi: {
      label: "US air quality index",
      quantity: "index",
      t: [101, 201, 301],
      zero: 0,
      source: "US EPA AQI categories",
      url: "https://www.airnow.gov/aqi/aqi-basics/",
      official: true,
    },
  };
}
