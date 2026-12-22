"use client";
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { cookieOptions, supabaseConfig as c } from "./config";
import type { Database } from "./database.types";

/** null when Supabase is not configured: the app then runs in guest mode and stores data on the device. */
export const supabase: SupabaseClient<Database> | null = c
  ? createBrowserClient<Database>(c.url, c.key, { cookieOptions: cookieOptions(typeof location !== "undefined" && location.protocol === "https:") })
  : null;
