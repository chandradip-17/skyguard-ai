import "server-only";

export class UpstreamError extends Error {
  constructor(public service: string, public status: number, message: string) {
    super(message);
  }
}

/** Fetch JSON from an upstream with a timeout, one retry on 5xx or network failure, and Next's data cache. */
export async function getJson<T>(service: string, url: string, opts: { revalidate: number; timeoutMs?: number; headers?: Record<string, string> }): Promise<T> {
  let last: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { accept: "application/json", ...opts.headers },
        signal: AbortSignal.timeout(opts.timeoutMs ?? 9000),
        next: { revalidate: opts.revalidate },
      });
      if (!res.ok) {
        const err = new UpstreamError(service, res.status, `${service} answered ${res.status}`);
        if (res.status < 500) throw err;
        last = err;
        continue;
      }
      return JSON.parse((await res.text()).replace(/^\uFEFF/, "")) as T;
    } catch (e) {
      if (e instanceof UpstreamError && e.status < 500) throw e;
      last = e;
    }
  }
  throw last instanceof UpstreamError ? last : new UpstreamError(service, 504, `${service} did not respond in time`);
}

/** Fixed-window limiter per client and route. In-memory: per instance, which is enough to stop runaway loops. */
const windows = new Map<string, { n: number; reset: number }>();

export function limited(req: Request, route: string, perMinute: number): Response | null {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const key = `${route}:${ip}`;
  const now = Date.now();
  if (windows.size > 5000) for (const [k, w] of windows) if (w.reset < now) windows.delete(k);
  const w = windows.get(key);
  if (!w || w.reset < now) {
    windows.set(key, { n: 1, reset: now + 60000 });
    return null;
  }
  if (++w.n <= perMinute) return null;
  const wait = Math.ceil((w.reset - now) / 1000);
  return Response.json({ error: `Too many requests. Try again in ${wait} seconds.` }, { status: 429, headers: { "retry-after": String(wait) } });
}

export function fail(e: unknown): Response {
  if (e instanceof UpstreamError) {
    console.error(`[upstream] ${e.service} ${e.status}: ${e.message}`);
    const busy = e.status === 429;
    return Response.json(
      { error: busy ? `${e.service} is rate limiting requests right now. Try again in a minute.` : `${e.service} could not be reached. No data is shown rather than a guess.` },
      { status: busy ? 503 : 502 },
    );
  }
  console.error(e);
  return Response.json({ error: "Something went wrong on our side." }, { status: 500 });
}

export const bad = (error: string) => Response.json({ error }, { status: 400 });
