import { bad, fail, limited } from "@/lib/server/http";
import { coords, params } from "@/lib/server/query";
import { getWeather } from "@/lib/server/weather";

export async function GET(req: Request) {
  const stop = limited(req, "weather", 90);
  if (stop) return stop;
  const q = coords.safeParse(params(req));
  if (!q.success) return bad("Give a latitude between -90 and 90 and a longitude between -180 and 180.");
  try {
    return Response.json(await getWeather(q.data.lat, q.data.lon), { headers: { "cache-control": "public, max-age=120, s-maxage=600" } });
  } catch (e) {
    return fail(e);
  }
}
