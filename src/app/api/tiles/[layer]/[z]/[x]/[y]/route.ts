import { z } from "zod";
import { bad, limited } from "@/lib/server/http";

const schema = z.object({
  layer: z.enum(["temp_new", "clouds_new", "precipitation_new", "wind_new"]),
  z: z.coerce.number().int().min(0).max(12),
  x: z.coerce.number().int().min(0),
  y: z.coerce.number().int().min(0),
});

/** Proxies OpenWeatherMap tiles so the API key never reaches the browser. */
export async function GET(req: Request, ctx: { params: Promise<{ layer: string; z: string; x: string; y: string }> }) {
  const key = process.env.OPENWEATHER_API_KEY;
  if (!key) return Response.json({ error: "OpenWeatherMap is not configured." }, { status: 503 });
  const stop = limited(req, "tiles", 600);
  if (stop) return stop;
  const p = schema.safeParse(await ctx.params);
  if (!p.success) return bad("Bad tile address.");
  const { layer, z: zoom, x, y } = p.data;
  try {
    const res = await fetch(`https://tile.openweathermap.org/map/${layer}/${zoom}/${x}/${y}.png?appid=${key}`, { signal: AbortSignal.timeout(8000), next: { revalidate: 600 } });
    if (!res.ok) return Response.json({ error: "Tile unavailable." }, { status: 502 });
    return new Response(res.body, { headers: { "content-type": "image/png", "cache-control": "public, max-age=600" } });
  } catch {
    return Response.json({ error: "Tile unavailable." }, { status: 502 });
  }
}
