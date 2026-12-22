import "server-only";
import { haversineKm } from "../geo";
import type { AlertFeedStatus, OfficialAlert } from "../weather/types";
import { getJson } from "./http";
import { gdacsEvents } from "./weather";

interface Where { lat: number; lon: number; cc?: string; admin?: string; name?: string }
type Sev = OfficialAlert["severity"];

const UA = { "user-agent": "weather-safety-app" };
const clip = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const plain = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
/** Only http(s) links from third-party feeds may become an href. */
const safeUrl = (u: string | undefined, fallback: string) => (u && /^https?:\/\//.test(u) ? u : fallback);

async function nws(w: Where): Promise<OfficialAlert[]> {
  const r = await getJson<{ features: { properties: Record<string, string | null> }[] }>(
    "US National Weather Service", `https://api.weather.gov/alerts/active?point=${w.lat.toFixed(3)},${w.lon.toFixed(3)}`, { revalidate: 120, headers: UA });
  return r.features.map(({ properties: p }) => ({
    id: p.id ?? "", event: p.event ?? "Alert", headline: p.headline ?? p.event ?? "", severity: (p.severity as Sev) ?? "Unknown", area: clip(p.areaDesc ?? "", 160),
    issuer: p.senderName ?? "National Weather Service", starts: p.onset ?? p.effective, ends: p.ends ?? p.expires,
    instruction: p.instruction ? clip(p.instruction.replace(/\s+/g, " "), 500) : undefined,
    url: "https://www.weather.gov/", relevance: "here" as const, source: "NWS",
  }));
}

/** NDMA timestamps look like "Tue Dec 22 17:30:00 IST 2026". */
export function parseIst(s: string | undefined): string | null {
  const m = s?.match(/^\w{3} (\w{3}) (\d{1,2}) (\d{2}:\d{2}:\d{2}) IST (\d{4})$/);
  if (!m) return null;
  const d = new Date(`${m[2]} ${m[1]} ${m[4]} ${m[3]} GMT+0530`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

async function sachet(w: Where): Promise<OfficialAlert[]> {
  const list = await getJson<Record<string, string | number>[]>("NDMA SACHET", "https://sachet.ndma.gov.in/cap_public_website/FetchAllAlertDetails", { revalidate: 300 });
  const sev: Record<string, Sev> = { yellow: "Moderate", orange: "Severe", red: "Extreme" };
  return list.flatMap((a) => {
    const [x, y] = String(a.centroid ?? "").split(",").map(Number);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return [];
    const area = String(a.area_description ?? "");
    const text = plain(`${area} ${a.warning_message ?? ""}`);
    // The feed gives a centre and a size, not a boundary, so nearness is approximate.
    const radius = Math.sqrt(Number(a.area_covered || 0) / Math.PI);
    const named = Boolean(w.name && w.name.length > 3 && text.includes(plain(w.name)));
    const near = haversineKm(w.lat, w.lon, y, x) <= Math.max(25, radius);
    const state = Boolean(w.admin && text.includes(plain(w.admin)));
    return [{
      id: `sachet-${a.identifier}`, event: String(a.disaster_type ?? "Alert"), headline: clip(String(a.warning_message ?? ""), 400),
      severity: sev[String(a.severity_color)] ?? "Unknown", area, issuer: String(a.alert_source ?? "NDMA"),
      starts: parseIst(String(a.effective_start_time)), ends: parseIst(String(a.effective_end_time)),
      url: "https://sachet.ndma.gov.in/", relevance: named || near ? ("here" as const) : state ? ("region" as const) : ("country" as const), source: "NDMA SACHET",
    }];
  });
}

async function swic(w: Where): Promise<OfficialAlert[]> {
  const cc = w.cc?.toLowerCase();
  if (!cc) return [];
  const r = await getJson<{ items: { id: string; event: string; headline: string; sent: string; expires: string; areaDesc: string; s: number; url?: string; capURL?: string }[] }>(
    "WMO Severe Weather Information Centre", "https://severeweather.wmo.int/v2/json/wmo_all.json", { revalidate: 600, timeoutMs: 12000 });
  const sev: Sev[] = ["Unknown", "Minor", "Moderate", "Severe", "Extreme"];
  const utc = (s: string) => (s ? `${s.replace(" ", "T")}Z` : null);
  const now = Date.now();
  return r.items
    .filter((i) => (i.url ?? i.capURL ?? "").startsWith(`${cc}-`))
    .filter((i) => !i.expires || Date.parse(utc(i.expires)!) > now)
    .map((i) => {
      const text = plain(`${i.areaDesc} ${i.headline}`);
      const has = (v?: string) => Boolean(v && v.length > 2 && text.includes(plain(v)));
      return {
        id: i.id, event: i.event, headline: clip(i.headline || i.event, 300), severity: sev[i.s] ?? "Unknown", area: clip(i.areaDesc, 160),
        issuer: "National weather service via WMO", starts: utc(i.sent), ends: utc(i.expires),
        url: "https://severeweather.wmo.int/", relevance: has(w.name) ? ("here" as const) : has(w.admin) ? ("region" as const) : ("country" as const), source: "WMO SWIC",
      };
    });
}

async function gdacs(w: Where): Promise<OfficialAlert[]> {
  const events = await gdacsEvents();
  return events.flatMap((f) => {
    const p = f.properties;
    const [x, y] = f.geometry.coordinates;
    const km = haversineKm(w.lat, w.lon, y, x);
    if (km > 1500) return [];
    const sev: Record<string, Sev> = { Green: "Minor", Orange: "Severe", Red: "Extreme" };
    return [{
      id: `gdacs-${p.eventid}`, event: p.name, headline: `${p.severitydata?.severitytext || p.name}. Centre about ${Math.round(km)} km away.`,
      severity: sev[p.alertlevel] ?? "Unknown", area: p.country || "Open ocean", issuer: `GDACS (${p.source})`, starts: `${p.fromdate}Z`, ends: null,
      url: safeUrl(p.url.report, "https://www.gdacs.org/"), relevance: km <= 300 ? ("here" as const) : ("region" as const), source: "GDACS",
    }];
  });
}

export async function getOfficialAlerts(w: Where): Promise<{ alerts: OfficialAlert[]; feeds: AlertFeedStatus[]; elsewhere: number; checkedAt: number }> {
  const jobs: [string, Promise<OfficialAlert[]>][] = [["GDACS", gdacs(w)]];
  if (w.cc === "US") jobs.push(["US National Weather Service", nws(w)]);
  else if (w.cc === "IN") jobs.push(["NDMA SACHET (India)", sachet(w)], ["WMO SWIC", swic(w)]);
  else if (w.cc) jobs.push(["WMO SWIC", swic(w)]);
  const done = await Promise.allSettled(jobs.map(([, p]) => p));
  const all = done.flatMap((d) => (d.status === "fulfilled" ? d.value : []));
  const seen = new Set<string>();
  const rank = { Extreme: 0, Severe: 1, Moderate: 2, Minor: 3, Unknown: 4 };
  const uniq = all.filter((a) => {
    const k = `${a.event}|${a.headline}|${a.area}`;
    return seen.has(k) ? false : (seen.add(k), true);
  });
  const close = uniq.filter((a) => a.relevance !== "country").sort((a, b) => (a.relevance === b.relevance ? rank[a.severity] - rank[b.severity] : a.relevance === "here" ? -1 : 1));
  return {
    alerts: close.slice(0, 40),
    elsewhere: uniq.length - close.length,
    feeds: jobs.map(([name], i) => ({ name, ok: done[i].status === "fulfilled" })),
    checkedAt: Date.now(),
  };
}
