import { describe, expect, it } from "vitest";
import { fromFavorite, fromPreferences, reconcile, toFavorite, toPreferences, type Prefs } from "@/lib/supabase/sync";
import type { Place } from "@/lib/weather/types";
import { METRIC } from "@/lib/weather/units";

const place = (id: string): Place => ({ id, name: `City ${id}`, admin: undefined, country: "India", countryCode: "IN", lat: 1, lon: 2 });
const prefs: Prefs = { units: METRIC, lang: "en", profile: "citizen", notify: { rain: true, temperature: true, heat: true, severe: true, forecast: true, saved: true }, browserNotify: false };
const now = "2026-01-01T00:00:00Z";
const row = (over: Partial<Prefs> = {}) => ({ ...toPreferences("me", { ...prefs, ...over }), updated_at: now });
const ids = (r: { favorites: Place[] }) => r.favorites.map((f) => f.id);

describe("account sync", () => {
  it("round-trips places and preferences without losing anything", () => {
    const p = place("a");
    expect(fromFavorite({ ...toFavorite("me", p), id: "x", created_at: now })).toEqual(p);
    const mine: Prefs = { ...prefs, units: { temp: "F", wind: "mph", rain: "in", clock: "12" }, lang: "bn", profile: "farmer", browserNotify: true };
    expect(fromPreferences(row(mine), prefs)).toEqual(mine);
  });
  it("adds a guest's places and settings to a new account", () => {
    const r = reconcile("me", { ...prefs, favorites: [place("a")], account: null, unsynced: false }, { favorites: [], prefs: null });
    expect(ids(r)).toEqual(["a"]);
    expect(r).not.toHaveProperty("units");
  });
  it("does not bring back a place that was removed on another device", () => {
    expect(ids(reconcile("me", { ...prefs, favorites: [place("a"), place("b")], account: "me", unsynced: false }, { favorites: [place("b")], prefs: null }))).toEqual(["b"]);
  });
  it("keeps changes this device could not save", () => {
    const r = reconcile("me", { ...prefs, lang: "fr", favorites: [place("a")], account: "me", unsynced: true }, { favorites: [place("b")], prefs: row({ lang: "es" }) });
    expect(ids(r)).toEqual(["b", "a"]);
    expect(r).not.toHaveProperty("lang");
  });
  it("never carries one account's places into another", () => {
    for (const unsynced of [true, false]) expect(ids(reconcile("me", { ...prefs, favorites: [place("a")], account: "someone else", unsynced }, { favorites: [], prefs: row({ lang: "es" }) }))).toEqual([]);
  });
});
