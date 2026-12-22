import { z } from "zod";
import { groundingJson, type Grounding } from "@/lib/ai/context";
import { activeProvider, describeFailure } from "@/lib/ai/provider";
import { officialLead, ruleAnswer } from "@/lib/ai/rules";
import { LANGS } from "@/lib/i18n";
import { assess } from "@/lib/risk/engine";
import { getOfficialAlerts } from "@/lib/server/alerts";
import { bad, fail, limited } from "@/lib/server/http";
import { latSchema, lonSchema } from "@/lib/server/query";
import { getWeather } from "@/lib/server/weather";

export const maxDuration = 60;

const schema = z.object({
  question: z.string().trim().min(1).max(500),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().min(1).max(4000) })).max(12).default([]),
  lang: z.enum(["en", "hi", "bn", "es", "fr"]).default("en"),
  profile: z.enum(["citizen", "farmer", "traveler", "student"]).default("citizen"),
  units: z.object({ temp: z.enum(["C", "F"]), wind: z.enum(["kmh", "ms", "mph", "kn"]), rain: z.enum(["mm", "in"]), clock: z.enum(["24", "12"]) }),
  place: z.object({ name: z.string().min(1).max(80), admin: z.string().max(80).optional(), countryCode: z.string().length(2).optional(), lat: latSchema, lon: lonSchema }),
});

/** Streams plain text. The x-sky-engine header says what wrote it, and x-sky-note says why the rules engine stepped in. */
export async function POST(req: Request) {
  const stop = limited(req, "assistant", 12);
  if (stop) return stop;
  const body = schema.safeParse(await req.json().catch(() => null));
  if (!body.success) return bad("That question could not be read. Keep it under 500 characters.");
  const { question, history, lang, profile, units, place } = body.data;

  let g: Grounding;
  try {
    const [bundle, official] = await Promise.all([
      getWeather(place.lat, place.lon),
      getOfficialAlerts({ lat: place.lat, lon: place.lon, cc: place.countryCode?.toUpperCase(), admin: place.admin, name: place.name }).catch(() => null),
    ]);
    g = { place: place.name, bundle, risk: assess(bundle), alerts: official?.alerts ?? null, profile, units };
  } catch (e) {
    return fail(e);
  }

  const headers = (engine: string, note = "") => ({ "content-type": "text/plain; charset=utf-8", "cache-control": "no-store", "x-sky-engine": engine, ...(note ? { "x-sky-note": note } : {}) });
  const provider = activeProvider();
  if (!provider) return new Response(ruleAnswer(question, lang, g), { headers: headers("rules", "No AI model is configured.") });

  // The Messages API needs the history to start with a user turn and alternate.
  const turns = history.filter((m, i, a) => i === 0 || a[i - 1].role !== m.role);
  while (turns[0]?.role === "assistant") turns.shift();
  while (turns.at(-1)?.role === "user") turns.pop();

  const it = provider({ question, history: turns, language: LANGS.find((l) => l.id === lang)!.english, weather: groundingJson(g) }, req.signal);
  let first: IteratorResult<string>;
  try {
    first = await it.next();
    if (first.done) throw new Error("empty answer");
  } catch (e) {
    console.error("[assistant]", e instanceof Error ? e.message : e);
    return new Response(ruleAnswer(question, lang, g), { headers: headers("rules", describeFailure(e)) });
  }

  const enc = new TextEncoder();
  const warning = officialLead(g, lang);
  const stream = new ReadableStream<Uint8Array>({
    async start(c) {
      // Placed by code, not left to the model.
      if (warning) c.enqueue(enc.encode(`${warning}\n\n`));
      c.enqueue(enc.encode(first.value as string));
      try {
        for await (const chunk of it) c.enqueue(enc.encode(chunk));
      } catch (e) {
        if (!req.signal.aborted) c.enqueue(enc.encode(`\n\n${describeFailure(e)} The answer above may be incomplete.`));
      }
      c.close();
    },
    async cancel() {
      await it.return(undefined);
    },
  });
  return new Response(stream, { headers: headers("claude") });
}
