"use client";
import { useEffect } from "react";
import useSWR from "swr";
import type { Report } from "../store";
import { supabase } from "./client";
import { dbMessage } from "./errors";

/** Guests may read reports but not who wrote them, so they must not ask for user_id. */
const PUBLIC = "id, report_type, description, latitude, longitude, area, created_at, image_path, verification_status, confirmations" as const;
const DAYS = 14;
const BUCKET = "report-images";

/** Shared reports from the last two weeks, kept current through Supabase Realtime. */
export function useSharedReports(uid?: string) {
  const swr = useSWR<Report[], Error>(supabase ? ["reports", uid ?? ""] : null, async () => {
    const db = supabase!;
    const since = new Date(Date.now() - DAYS * 86400000).toISOString();
    const recent = () => db.from("community_reports").select(PUBLIC).gte("created_at", since).order("created_at", { ascending: false }).limit(200);
    const [all, own] = await Promise.all([recent(), uid ? db.from("community_reports").select("id").eq("user_id", uid).gte("created_at", since) : null]);
    const error = all.error ?? own?.error;
    if (error) throw new Error(dbMessage(error, "Shared reports could not be loaded."));
    const mine = new Set(own?.data?.map((r) => r.id));
    return (all.data ?? []).map((r) => ({
      id: r.id, category: r.report_type, description: r.description, lat: r.latitude, lon: r.longitude, area: r.area, createdAt: r.created_at,
      status: r.verification_status as Report["status"], confirmations: r.confirmations, mine: mine.has(r.id), origin: "shared" as const,
      image: r.image_path ? db.storage.from(BUCKET).getPublicUrl(r.image_path).data.publicUrl : null,
    }));
  }, { revalidateOnFocus: false, errorRetryCount: 2 });
  const { mutate } = swr;
  useEffect(() => {
    if (!supabase) return;
    const db = supabase;
    const ch = db.channel("community-reports").on("postgres_changes", { event: "*", schema: "public", table: "community_reports" }, () => void mutate()).subscribe();
    return () => { void db.removeChannel(ch); };
  }, [mutate]);
  return swr;
}

const check = (error: { message: string; code?: string } | null, say: string) => { if (error) throw new Error(dbMessage(error, say)); };

export async function shareReport(r: Pick<Report, "category" | "description" | "lat" | "lon" | "area">, image: Blob | null) {
  const db = supabase!;
  let image_path: string | null = null;
  if (image) {
    // The address is public, so it must not contain the account ID. Storage records the owner itself.
    image_path = `${crypto.randomUUID()}.jpg`;
    check((await db.storage.from(BUCKET).upload(image_path, image, { contentType: "image/jpeg" })).error, "The photo could not be uploaded. Try again or send the report without it.");
  }
  const { error } = await db.from("community_reports").insert({ report_type: r.category, description: r.description, latitude: r.lat, longitude: r.lon, area: r.area, image_path });
  // A photo without its report would stay public with nobody able to see why.
  if (error && image_path) await db.storage.from(BUCKET).remove([image_path]);
  check(error, "The report could not be shared. Try again.");
}
export const confirmReport = async (id: string) => check((await supabase!.from("report_confirmations").insert({ report_id: id })).error, "Your confirmation was not saved. You can confirm a report once, and not your own.");
export const moderateReport = async (id: string, status: "verified" | "rejected") => check((await supabase!.rpc("moderate_report", { report: id, new_status: status })).error, "The status was not changed. Only moderators can do this.");
export async function deleteReport(id: string, image?: string | null) {
  check((await supabase!.from("community_reports").delete().eq("id", id)).error, "The report was not deleted.");
  const path = image?.split(`/${BUCKET}/`)[1];
  if (path) check((await supabase!.storage.from(BUCKET).remove([path])).error, "The report was deleted, but its photo was not.");
}
