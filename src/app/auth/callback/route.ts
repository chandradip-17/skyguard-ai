import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Email links land here. The one-time code is swapped for a session, then the visitor moves on to a fixed page. */
export async function GET(request: NextRequest) {
  const { nextUrl: url } = request;
  const reset = url.searchParams.get("next") === "password";
  const go = (path: string) => NextResponse.redirect(new URL(path, url), { headers: { "cache-control": "private, no-store" } });

  const code = url.searchParams.get("code");
  if (!code) return go("/login?notice=expired");
  const db = await createClient(url.protocol === "https:");
  if (!db) return go("/login");
  const { error } = await db.auth.exchangeCodeForSession(code).catch((e: Error) => ({ error: e }));
  if (error) {
    console.error("[auth]", error.message);
    // Usually the link was opened in another browser than the one that asked for it.
    return go(`/login?notice=${reset ? "reset-elsewhere" : "elsewhere"}`);
  }
  return go(reset ? "/login?mode=new" : "/overview");
}
