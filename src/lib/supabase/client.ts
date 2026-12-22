"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** null when Supabase is not configured: the app then runs in guest mode and stores data on the device. */
export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null;
