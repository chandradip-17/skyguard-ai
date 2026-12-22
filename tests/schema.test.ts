import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";

/** Runs the real migration on an in-process Postgres with small stand-ins for Supabase's auth and storage schemas. */
const STUBS = `
create role anon; create role authenticated;
create schema auth; create schema storage;
create table auth.users (id uuid primary key);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id serial primary key, bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant usage on schema public, auth, storage to anon, authenticated;
grant all on storage.objects to authenticated; grant usage on sequence storage.objects_id_seq to authenticated;
alter default privileges in schema public grant all on tables to anon, authenticated;
create publication supabase_realtime;`;

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const [A, B, C, D, MOD] = [1, 2, 3, 4, 5].map(id);
const db = new PGlite();
/** Runs one statement as a signed-in user, or as anon when uid is null. */
const as = async <T = Record<string, unknown>>(uid: string | null, sql: string, args: unknown[] = []) =>
  db.transaction(async (tx) => {
    await tx.query("select set_config('request.uid', $1, true)", [uid ?? ""]);
    await tx.exec(`set local role ${uid ? "authenticated" : "anon"}`);
    return (await tx.query<T>(sql, args)).rows;
  });
const report = (uid: string | null, over = "") => as<{ id: string; lat: number; lon: number; status: string }>(uid, `insert into reports (category, description, lat, lon, area${over && ", " + over.split("=")[0]}) values ('flood', 'Water on the main road', 22.56789, 88.36321, 'Kolkata'${over && ", " + over.split("=")[1]}) returning id, lat, lon, status`);

beforeAll(async () => {
  await db.exec(STUBS);
  await db.exec(readFileSync("supabase/migrations/20261222000000_init.sql", "utf8"));
  for (const u of [A, B, C, D, MOD]) await db.query("insert into auth.users values ($1)", [u]);
  await db.query("update profiles set role = 'moderator' where id = $1", [MOD]);
});

describe("profiles and favorites", () => {
  it("creates a profile on sign-up that only its owner can read", async () => {
    expect(await as(A, "select id from profiles")).toEqual([{ id: A }]);
    await expect(as(null, "select id from profiles")).rejects.toThrow(/permission denied/);
  });
  it("lets users save preferences but not make themselves moderator", async () => {
    await as(A, "update profiles set preferences = '{\"lang\":\"hi\"}' where id = $1", [A]);
    expect(await as(A, "select preferences from profiles")).toEqual([{ preferences: { lang: "hi" } }]);
    await expect(as(A, "update profiles set role = 'moderator' where id = $1", [A])).rejects.toThrow(/permission denied/);
  });
  it("keeps favorites private and supports the app's upsert", async () => {
    const up = "insert into favorites (user_id, place_id, place) values ($1, 'x', '{\"name\":\"X\"}') on conflict (user_id, place_id) do update set place = excluded.place";
    await as(A, up, [A]);
    await as(A, up, [A]);
    expect(await as(A, "select place_id from favorites")).toHaveLength(1);
    expect(await as(B, "select place_id from favorites")).toHaveLength(0);
    await expect(as(B, up, [A])).rejects.toThrow(/row-level security/);
  });
});

describe("reports", () => {
  it("rounds the location and starts unverified", async () => {
    const [r] = await report(A);
    expect(r).toMatchObject({ lat: 22.57, lon: 88.36, status: "unverified" });
  });
  it("refuses guests, forged status, forged counts, other users and foreign photos", async () => {
    await expect(report(null)).rejects.toThrow(/permission denied/);
    await expect(report(A, "status='verified'")).rejects.toThrow(/permission denied/);
    await expect(report(A, "confirmations=99")).rejects.toThrow(/permission denied/);
    await expect(report(A, `user_id='${B}'`)).rejects.toThrow(/permission denied/);
    await expect(report(A, `image_path='${B}/x.jpg'`)).rejects.toThrow(/own_image/);
  });
  it("needs three other people before it counts as corroborated", async () => {
    const [r] = await report(B);
    const ok = (u: string) => as(u, "insert into report_confirmations (report_id) values ($1)", [r.id]);
    const state = async () => (await as(null, "select status, confirmations from reports where id = $1", [r.id]))[0];
    await expect(ok(B)).rejects.toThrow(/row-level security/);
    await ok(A);
    await expect(ok(A)).rejects.toThrow(/duplicate key/);
    await ok(C);
    expect(await state()).toEqual({ status: "unverified", confirmations: 2 });
    await ok(D);
    expect(await state()).toEqual({ status: "corroborated", confirmations: 3 });
  });
  it("lets only moderators change a status, and hides rejected reports", async () => {
    const [r] = await report(C);
    const mod = (u: string, s: string) => as(u, "select moderate_report($1, $2)", [r.id, s]);
    await expect(mod(C, "verified")).rejects.toThrow(/Only moderators/);
    await expect(as(C, "update reports set status = 'verified' where id = $1", [r.id])).rejects.toThrow(/permission denied/);
    await mod(MOD, "rejected");
    const seen = (u: string | null) => as(u, "select id from reports where id = $1", [r.id]);
    expect(await seen(null)).toHaveLength(0);
    expect(await seen(A)).toHaveLength(0);
    expect(await seen(C)).toHaveLength(1);
    expect(await seen(MOD)).toHaveLength(1);
  });
  it("lets people delete only their own reports", async () => {
    const [r] = await report(D);
    await as(A, "delete from reports where id = $1", [r.id]);
    expect(await as(null, "select id from reports where id = $1", [r.id])).toHaveLength(1);
    await as(D, "delete from reports where id = $1", [r.id]);
    expect(await as(null, "select id from reports where id = $1", [r.id])).toHaveLength(0);
  });
  it("stops the sixth report in an hour", async () => {
    for (let i = 0; i < 5; i++) await report(MOD);
    await expect(report(MOD)).rejects.toThrow(/Too many reports/);
  });
});

it("only accepts photos in the uploader's own folder", async () => {
  const put = (u: string, name: string) => as(u, "insert into storage.objects (bucket_id, name) values ('report-images', $1)", [name]);
  await put(A, `${A}/one.jpg`);
  await expect(put(A, `${B}/one.jpg`)).rejects.toThrow(/row-level security/);
});
