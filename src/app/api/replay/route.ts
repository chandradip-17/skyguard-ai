import { REPLAY_EVENTS } from "@/lib/risk/events";
import { bad, fail, limited } from "@/lib/server/http";
import { params } from "@/lib/server/query";
import { getReplay } from "@/lib/server/weather";

export async function GET(req: Request) {
  const stop = limited(req, "replay", 30);
  if (stop) return stop;
  const event = REPLAY_EVENTS.find((e) => e.id === params(req).event);
  if (!event) return bad("Unknown event.");
  try {
    return Response.json(await getReplay(event), { headers: { "cache-control": "public, max-age=86400" } });
  } catch (e) {
    return fail(e);
  }
}
