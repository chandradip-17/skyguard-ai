import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cookieOptions, supabaseConfig as c } from "./config";
import type { Database } from "./database.types";

/** A client for one request in a route handler or server action. It acts as the signed-in user, so row level security applies. */
export async function createClient(https: boolean) {
  if (!c) return null;
  const jar = await cookies();
  return createServerClient<Database>(c.url, c.key, {
    cookieOptions: cookieOptions(https),
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => list.forEach(({ name, value, options }) => jar.set(name, value, options)),
    },
  });
}
