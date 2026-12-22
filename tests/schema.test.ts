import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

/** Runs the real migrations on an in-process Postgres with small stand-ins for Supabase's auth and storage schemas. */
const STUBS = `
create role anon; create role authenticated;
create schema auth; create schema storage;
create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id serial primary key, bucket_id text, name text, owner_id text default auth.uid()::text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant usage on schema public, auth, storage to anon, authenticated;
grant all on storage.objects to authenticated; grant usage on sequence storage.objects_id_seq to authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
create publication supabase_realtime;`;

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const [A, B, C, D, MOD, EARLY, NAMED] = [1, 2, 3, 4, 5, 6, 7].map(id);
const db = new PGlite();
/** Runs one statement as a signed-in user, or as anon when uid is null. */
const as = async <T = Record<string, unknown>>(uid: string | null, sql: string, args: unknown[] = []) =>
  db.transaction(async (tx) => {
    await tx.query("select set_config('request.uid', $1, true)", [uid ?? ""]);
    await tx.exec(`set local role ${uid ? "authenticated" : "anon"}`);
    return (await tx.query<T>(sql, args)).rows;
  });
const report = (uid: string | null, over = "") => as<{ id: string; latitude: number; longitude: number; verification_status: string }>(uid, `insert into community_reports (report_type, description, latitude, longitude, area${over && ", " + over.split("=")[0]}) values ('flood', 'Water on the main road', 22.56789, 88.36321, 'Kolkata'${over && ", " + over.split("=")[1]}) returning id, latitude, longitude, verification_status`);

beforeAll(async () => {
  await db.exec(STUBS);
  await db.query("insert into auth.users values ($1)", [EARLY]);
  const dir = "supabase/migrations/";
  const sql = readdirSync(dir).sort().map((f) => readFileSync(dir + f, "utf8")).join("\n");
  await db.exec(sql);
  await db.exec(sql); // Running them twice must be harmless.
  for (const u of [A, B, C, D, MOD]) await db.query("insert into auth.users values ($1)", [u]);
  await db.query("update profiles set role = 'moderator' where id = $1", [MOD]);
});

describe("profiles and favorites", () => {
  it("creates a profile on sign-up that only its owner can read", async () => {
    expect(await as(A, "select id from profiles")).toEqual([{ id: A }]);
    await expect(as(null, "select id from profiles")).rejects.toThrow(/permission denied/);
  });
  it("copies a safe name from sign-up and ignores a bad avatar link", async () => {
    await db.query("insert into auth.users values ($1, $2)", [NAMED, { full_name: ` ${"n".repeat(200)}`, avatar_url: "javascript:alert(1)" }]);
    const [p] = await as<{ full_name: string; avatar_url: null }>(NAMED, "select full_name, avatar_url from profiles");
    expect(p).toEqual({ full_name: "n".repeat(80), avatar_url: null });
  });
  it("gives accounts that existed before the migration a profile", async () => {
    expect(await as(EARLY, "select id from profiles")).toEqual([{ id: EARLY }]);
  });
  it("lets users edit their name but not make themselves moderator or touch other profiles", async () => {
    await as(A, "update profiles set full_name = 'Asha' where id = $1", [A]);
    expect(await as(A, "select full_name from profiles")).toEqual([{ full_name: "Asha" }]);
    await expect(as(A, "update profiles set role = 'moderator' where id = $1", [A])).rejects.toThrow(/permission denied/);
    expect(await as(A, "update profiles set full_name = 'x' where id = $1 returning id", [B])).toEqual([]);
  });
  it("keeps favorites private and saves a place once", async () => {
    const add = "insert into favorite_locations (user_id, place_id, city, country, latitude, longitude) values ($1, 'x', 'X', 'Y', 1, 2) on conflict (user_id, place_id) do nothing";
    await as(A, add, [A]);
    await as(A, add, [A]);
    expect(await as(A, "select city from favorite_locations")).toEqual([{ city: "X" }]);
    expect(await as(B, "select city from favorite_locations")).toEqual([]);
    await expect(as(B, add, [A])).rejects.toThrow(/row-level security/);
    await expect(as(null, "select city from favorite_locations")).rejects.toThrow(/permission denied/);
    await as(B, "delete from favorite_locations where user_id = $1", [A]);
    expect(await as(A, "select city from favorite_locations")).toHaveLength(1);
  });
  it("keeps preferences private, supports the app's upsert and refuses unknown units", async () => {
    const put = "insert into weather_preferences (user_id, temperature_unit, notifications_enabled) values ($1, $2, true) on conflict (user_id) do update set user_id = excluded.user_id, temperature_unit = excluded.temperature_unit, notifications_enabled = excluded.notifications_enabled";
    await as(A, put, [A, "C"]);
    await as(A, put, [A, "F"]);
    expect(await as(A, "select temperature_unit, notifications_enabled from weather_preferences")).toEqual([{ temperature_unit: "F", notifications_enabled: true }]);
    expect(await as(B, "select * from weather_preferences")).toEqual([]);
    await expect(as(B, put, [A, "C"])).rejects.toThrow(/row-level security/);
    await expect(as(A, put, [A, "K"])).rejects.toThrow(/check constraint/);
  });
});

describe("reports", () => {
  it("rounds the location and starts unverified", async () => {
    const [r] = await report(A);
    expect(r).toMatchObject({ latitude: 22.57, longitude: 88.36, verification_status: "unverified" });
  });
  it("refuses guests, forged status, forged counts, other users and foreign photos", async () => {
    await expect(report(null)).rejects.toThrow(/permission denied/);
    await expect(report(A, "verification_status='verified'")).rejects.toThrow(/permission denied/);
    await expect(report(A, "confirmations=99")).rejects.toThrow(/permission denied/);
    await expect(report(A, `user_id='${B}'`)).rejects.toThrow(/permission denied/);
    await expect(report(A, "image_path='missing.jpg'")).rejects.toThrow(/not uploaded by you/);
  });
  it("shows guests the report but not who wrote it", async () => {
    expect((await as(null, "select description from community_reports")).length).toBeGreaterThan(0);
    await expect(as(null, "select user_id from community_reports")).rejects.toThrow(/permission denied/);
    await expect(as(null, "delete from community_reports")).rejects.toThrow(/permission denied/);
  });
  it("needs three other people before it counts as corroborated", async () => {
    const [r] = await report(B);
    const ok = (u: string) => as(u, "insert into report_confirmations (report_id) values ($1)", [r.id]);
    const state = async () => (await as(null, "select verification_status, confirmations from community_reports where id = $1", [r.id]))[0];
    await expect(ok(B)).rejects.toThrow(/row-level security/);
    await ok(A);
    await expect(ok(A)).rejects.toThrow(/duplicate key/);
    await ok(C);
    expect(await state()).toEqual({ verification_status: "unverified", confirmations: 2 });
    await ok(D);
    expect(await state()).toEqual({ verification_status: "corroborated", confirmations: 3 });
  });
  it("lets only moderators change a status, and hides rejected reports", async () => {
    const [r] = await report(C);
    const mod = (u: string, s: string) => as(u, "select moderate_report($1, $2)", [r.id, s]);
    await expect(mod(C, "verified")).rejects.toThrow(/Only moderators/);
    await expect(as(C, "update community_reports set verification_status = 'verified' where id = $1", [r.id])).rejects.toThrow(/permission denied/);
    await mod(MOD, "rejected");
    const seen = (u: string | null) => as(u, "select id from community_reports where id = $1", [r.id]);
    expect(await seen(null)).toHaveLength(0);
    expect(await seen(A)).toHaveLength(0);
    expect(await seen(C)).toHaveLength(1);
    expect(await seen(MOD)).toHaveLength(1);
  });
  it("lets people delete only their own reports", async () => {
    const [r] = await report(D);
    await as(A, "delete from community_reports where id = $1", [r.id]);
    expect(await as(null, "select id from community_reports where id = $1", [r.id])).toHaveLength(1);
    await as(D, "delete from community_reports where id = $1", [r.id]);
    expect(await as(null, "select id from community_reports where id = $1", [r.id])).toHaveLength(0);
  });
  it("stops the sixth report in an hour", async () => {
    for (let i = 0; i < 5; i++) await report(MOD);
    await expect(report(MOD)).rejects.toThrow(/Too many reports/);
  });
});

it("keeps photo addresses anonymous and each photo with its uploader", async () => {
  const photo = "9b2f6c1e-1111-4222-8333-444455556666.jpg";
  const put = (u: string, name: string) => as(u, "insert into storage.objects (bucket_id, name) values ('report-images', $1)", [name]);
  await put(D, photo);
  for (const bad of [`${D}/x.jpg`, `${D}.jpg`, "holiday.jpg", photo.replace("jpg", "html")]) await expect(put(D, bad)).rejects.toThrow(/row-level security/);
  await expect(report(C, `image_path='${photo}'`)).rejects.toThrow(/not uploaded by you/);
  expect(await report(D, `image_path='${photo}'`)).toHaveLength(1);
  await as(C, "delete from storage.objects where name = $1", [photo]);
  expect(await as(C, "select name from storage.objects")).toEqual([]);
  expect(await as(D, "select name from storage.objects")).toEqual([{ name: photo }]);
  await as(D, "delete from storage.objects where name = $1", [photo]);
  expect(await as(D, "select name from storage.objects")).toEqual([]);
});
