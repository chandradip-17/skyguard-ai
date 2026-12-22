import { getClimate } from "@/lib/server/climate";
import { bad, fail, limited } from "@/lib/server/http";
import { coords, params } from "@/lib/server/query";

export const maxDuration = 60;

export async function GET(req: Request) {
  const stop = limited(req, "climate", 15);
  if (stop) return stop;
  const q = coords.safeParse(params(req));
  if (!q.success) return bad("That location is not valid.");
  // MERRA-2 cells are about 50 km wide, so a tenth of a degree is plenty and shares cache entries.
  const r = (v: number) => Math.round(v * 10) / 10;
  try {
    return Response.json(await getClimate(r(q.data.lat), r(q.data.lon)), { headers: { "cache-control": "public, max-age=86400, s-maxage=2592000" } });
  } catch (e) {
    return fail(e);
  }
}
