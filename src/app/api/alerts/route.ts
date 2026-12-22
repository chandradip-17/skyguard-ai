import { z } from "zod";
import { getOfficialAlerts } from "@/lib/server/alerts";
import { bad, fail, limited } from "@/lib/server/http";
import { coords, params } from "@/lib/server/query";

const schema = coords.extend({
  cc: z.string().regex(/^[A-Za-z]{2}$/).transform((s) => s.toUpperCase()).optional(),
  admin: z.string().max(80).optional(),
  name: z.string().max(80).optional(),
});

export async function GET(req: Request) {
  const stop = limited(req, "alerts", 60);
  if (stop) return stop;
  const q = schema.safeParse(params(req));
  if (!q.success) return bad("That location is not valid.");
  try {
    return Response.json(await getOfficialAlerts(q.data), { headers: { "cache-control": "public, max-age=60, s-maxage=120" } });
  } catch (e) {
    return fail(e);
  }
}
