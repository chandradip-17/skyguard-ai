/** All values are stored in metric units and converted only for display. */
export interface Place {
  id: string;
  name: string;
  admin?: string;
  country?: string;
  countryCode?: string;
  lat: number;
  lon: number;
}

export interface Current {
  epoch: number;
  temp: number;
  feels: number;
  rh: number;
  precip: number;
  cloud: number;
  pressure: number;
  wind: number;
  windDir: number;
  gust: number;
  code: number;
  isDay: boolean;
  visibility: number | null;
  uv: number | null;
}

export interface Hour {
  epoch: number;
  temp: number;
  feels: number;
  rh: number;
  precip: number;
  precipProb: number | null;
  snow: number;
  cloud: number;
  pressure: number;
  visibility: number | null;
  wind: number;
  windDir: number;
  gust: number;
  code: number;
  isDay: boolean;
  uv: number | null;
  cape: number | null;
  aqi: number | null;
}

export interface Day {
  epoch: number;
  code: number;
  tmax: number;
  tmin: number;
  feelsMax: number;
  feelsMin: number;
  precip: number;
  precipProb: number | null;
  windMax: number;
  gustMax: number;
  windDir: number;
  sunrise: number | null;
  sunset: number | null;
  uvMax: number | null;
  et0: number | null;
}

export interface Air {
  epoch: number;
  usAqi: number | null;
  pm25: number | null;
  pm10: number | null;
  o3: number | null;
  no2: number | null;
}

export interface River {
  days: { epoch: number; discharge: number }[];
  /** Gumbel return levels fitted to modelled annual maxima; null when the cell has no meaningful river. */
  levels: { rp2: number; rp5: number; rp20: number; years: number } | null;
}

export interface Cyclone {
  id: string;
  name: string;
  lat: number;
  lon: number;
  distanceKm: number;
  alertLevel: string;
  severity: string;
  url: string;
  updated: string;
}

export type DataKind = "forecast" | "reanalysis" | "hypothetical";

export interface WeatherBundle {
  kind: DataKind;
  lat: number;
  lon: number;
  elevation: number;
  timezone: string;
  current: Current | null;
  hours: Hour[];
  days: Day[];
  air: Air | null;
  river: River | null;
  /** null means the cyclone feed could not be checked. */
  cyclones: Cyclone[] | null;
  source: { name: string; url: string; note: string };
  fetchedAt: number;
  /** Optional feeds that failed for this request. */
  missing: string[];
}

export type AlertRelevance = "here" | "region" | "country";

export interface OfficialAlert {
  id: string;
  event: string;
  headline: string;
  severity: "Minor" | "Moderate" | "Severe" | "Extreme" | "Unknown";
  area: string;
  issuer: string;
  starts: string | null;
  ends: string | null;
  instruction?: string;
  url: string;
  relevance: AlertRelevance;
  source: string;
}

export interface AlertFeedStatus {
  name: string;
  ok: boolean;
}
