import { z } from "zod";
import { bad, fail, getJson, limited } from "@/lib/server/http";
import { coords, params, snap } from "@/lib/server/query";
import type { Place } from "@/lib/weather/types";

const search = z.object({ q: z.string().trim().min(2).max(80), lang: z.enum(["en", "hi", "bn", "es", "fr"]).default("en") });

interface OmPlace { id: number; name: string; latitude: number; longitude: number; admin1?: string; country?: string; country_code?: string }
interface Bdc { city?: string; locality?: string; principalSubdivision?: string; countryName?: string; countryCode?: string }

export async function GET(req: Request) {
  const stop = limited(req, "geocode", 80);
  if (stop) return stop;
  const p = params(req);
  try {
    if ("lat" in p) {
      const c = coords.safeParse(p);
      if (!c.success) return bad("That position is not valid.");
      const { lat, lon } = c.data;
      const r = await getJson<Bdc>("Reverse geocoder", `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${snap(lat)}&longitude=${snap(lon)}&localityLanguage=en`, { revalidate: 604800 });
      const place: Place = {
        id: `${snap(lat)},${snap(lon)}`, lat: snap(lat), lon: snap(lon),
        name: r.city || r.locality || `${lat.toFixed(2)}, ${lon.toFixed(2)}`,
        admin: r.principalSubdivision || undefined, country: r.countryName || undefined, countryCode: r.countryCode || undefined,
      };
      return Response.json({ results: [place] });
    }
    const q = search.safeParse(p);
    if (!q.success) return bad("Type at least two letters.");
    // Bengali is not a supported geocoder language; results fall back to English there.
    const lang = q.data.lang === "bn" ? "en" : q.data.lang;
    const r = await getJson<{ results?: OmPlace[] }>("Place search", `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q.data.q)}&count=7&language=${lang}`, { revalidate: 86400 });
    const results: Place[] = (r.results ?? []).map((x) => ({
      id: String(x.id), name: x.name, admin: x.admin1, country: x.country, countryCode: x.country_code, lat: x.latitude, lon: x.longitude,
    }));
    return Response.json({ results });
  } catch (e) {
    return fail(e);
  }
}
