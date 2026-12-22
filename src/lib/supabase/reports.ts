"use client";
import { useEffect } from "react";
import useSWR from "swr";
import type { Report } from "../store";
import { supabase } from "./client";

interface Row { id: string; user_id: string; category: string; description: string; lat: number; lon: number; area: string; created_at: string; image_path: string | null; status: Report["status"]; confirmations: number }
const COLS = "id, user_id, category, description, lat, lon, area, created_at, image_path, status, confirmations";
const DAYS = 14;

/** Shared reports from the last two weeks, kept current through Supabase Realtime. */
export function useSharedReports(uid?: string) {
  const swr = useSWR<Report[], Error>(supabase ? ["reports", uid ?? ""] : null, async () => {
    const db = supabase!;
    const { data, error } = await db.from("reports").select(COLS).gte("created_at", new Date(Date.now() - DAYS * 86400000).toISOString()).order("created_at", { ascending: false }).limit(200);
    if (error) throw new Error("Shared reports could not be loaded.");
    return (data as Row[]).map((r) => ({
      id: r.id, category: r.category, description: r.description, lat: r.lat, lon: r.lon, area: r.area, createdAt: r.created_at, status: r.status, confirmations: r.confirmations, mine: r.user_id === uid, origin: "shared" as const,
      image: r.image_path ? db.storage.from("report-images").getPublicUrl(r.image_path).data.publicUrl : null,
    }));
  }, { revalidateOnFocus: false });
  const { mutate } = swr;
  useEffect(() => {
    if (!supabase) return;
    const db = supabase;
    const ch = db.channel("reports").on("postgres_changes", { event: "*", schema: "public", table: "reports" }, () => void mutate()).subscribe();
    return () => { void db.removeChannel(ch); };
  }, [mutate]);
  return swr;
}

const check = (error: { message: string } | null, say: string) => { if (error) { console.error("[reports]", error.message); throw new Error(say); } };

export async function shareReport(uid: string, r: Pick<Report, "category" | "description" | "lat" | "lon" | "area">, image: Blob | null) {
  const db = supabase!;
  let image_path: string | null = null;
  if (image) {
    image_path = `${uid}/${crypto.randomUUID()}.jpg`;
    check((await db.storage.from("report-images").upload(image_path, image, { contentType: "image/jpeg" })).error, "The photo could not be uploaded. Try again or send the report without it.");
  }
  check((await db.from("reports").insert({ category: r.category, description: r.description, lat: r.lat, lon: r.lon, area: r.area, image_path })).error, "The report could not be shared. You can send at most 5 reports an hour.");
}
export const confirmReport = async (id: string) => check((await supabase!.from("report_confirmations").insert({ report_id: id })).error, "Your confirmation was not saved. You can confirm a report once, and not your own.");
export const moderateReport = async (id: string, status: "verified" | "rejected") => check((await supabase!.rpc("moderate_report", { report: id, new_status: status })).error, "The status was not changed. Only moderators can do this.");
export async function deleteReport(id: string, image?: string | null) {
  check((await supabase!.from("reports").delete().eq("id", id)).error, "The report was not deleted.");
  const path = image?.split("/report-images/")[1];
  if (path) check((await supabase!.storage.from("report-images").remove([path])).error, "The report was deleted, but its photo was not.");
}
