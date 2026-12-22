import { MAX_FAVORITES, type State } from "../store";
import type { Place } from "../weather/types";
import type { Database } from "./database.types";

type Tables = Database["public"]["Tables"];
export type Prefs = Pick<State, "units" | "lang" | "profile" | "notify" | "browserNotify">;

export const toPreferences = (uid: string, s: Prefs): Tables["weather_preferences"]["Insert"] => ({
  user_id: uid, temperature_unit: s.units.temp, wind_unit: s.units.wind, rain_unit: s.units.rain, clock_format: s.units.clock,
  language: s.lang, advice_profile: s.profile, notifications_enabled: s.browserNotify, notification_types: s.notify,
});
/** The database only accepts values from the same lists, so the casts are safe. */
export const fromPreferences = (r: Tables["weather_preferences"]["Row"], now: Prefs): Prefs => ({
  units: { temp: r.temperature_unit, wind: r.wind_unit, rain: r.rain_unit, clock: r.clock_format } as Prefs["units"],
  lang: r.language as Prefs["lang"], profile: r.advice_profile as Prefs["profile"],
  notify: { ...now.notify, ...r.notification_types }, browserNotify: r.notifications_enabled,
});

export const toFavorite = (uid: string, p: Place): Tables["favorite_locations"]["Insert"] => ({
  user_id: uid, place_id: p.id, city: p.name, region: p.admin ?? null, country: p.country ?? null, country_code: p.countryCode ?? null, latitude: p.lat, longitude: p.lon,
});
export const fromFavorite = (r: Tables["favorite_locations"]["Row"]): Place => ({
  id: r.place_id, name: r.city, admin: r.region ?? undefined, country: r.country ?? undefined, countryCode: r.country_code ?? undefined, lat: r.latitude, lon: r.longitude,
});

/**
 * Decides what the device shows after an account loads.
 * A guest's data joins the account. After that the account wins, unless this device has changes it could not save.
 * Data that belongs to another account is never carried over.
 */
export function reconcile(uid: string, local: Prefs & Pick<State, "favorites" | "account" | "unsynced">, remote: { favorites: Place[]; prefs: Tables["weather_preferences"]["Row"] | null }) {
  const mine = local.account === uid;
  const pending = mine && local.unsynced;
  const keep = local.account === null || pending;
  const extra = keep ? local.favorites.filter((x) => !remote.favorites.some((y) => y.id === x.id)) : [];
  return {
    favorites: [...remote.favorites, ...extra].slice(0, MAX_FAVORITES),
    ...(remote.prefs && !pending ? fromPreferences(remote.prefs, local) : {}),
  };
}
