"use client";
import type { User } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { fromOtherTab, useStore, type State } from "../store";
import { supabase } from "./client";
import { dbMessage } from "./errors";
import { fromFavorite, fromPreferences, reconcile, toFavorite, toPreferences } from "./sync";

interface Auth { user: User | null; ready: boolean; role: "user" | "moderator"; syncError: string | null }
const Ctx = createContext<Auth>({ user: null, ready: true, role: "user", syncError: null });
export const useAuth = () => useContext(Ctx);

const SYNCED = ["units", "lang", "profile", "notify", "browserNotify", "favorites"] as const;
const changed = (a: State, b: State) => SYNCED.some((k) => a[k] !== b[k]);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(!supabase);
  const [role, setRole] = useState<Auth["role"]>("user");
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((e, session) => {
      setUser(session?.user ?? null);
      // The next person on this device must not see or inherit this account's places.
      if (e === "SIGNED_OUT" && useStore.getState().account) useStore.setState({ favorites: [], confirmed: [], account: null, unsynced: false });
      if (!session) { setRole("user"); setSyncError(null); }
      setReady(true);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const uid = user?.id;
  useEffect(() => {
    if (!supabase || !uid) return;
    const db = supabase;
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    let stop = () => {};
    let queue = Promise.resolve();

    const load = async () => {
      const [p, w, f, c] = await Promise.all([
        db.from("profiles").select("role").eq("id", uid).maybeSingle(),
        db.from("weather_preferences").select("*").eq("user_id", uid).maybeSingle(),
        db.from("favorite_locations").select("*").eq("user_id", uid).order("created_at"),
        db.from("report_confirmations").select("report_id").eq("user_id", uid).order("created_at", { ascending: false }).limit(200),
      ]);
      if (!live) return;
      const error = p.error ?? w.error ?? f.error;
      if (error) return setSyncError(`${dbMessage(error, "Your saved settings could not be loaded.")} Changes stay on this device for now.`);
      setSyncError(null);
      setRole(p.data?.role === "moderator" ? "moderator" : "user");
      const remote = (f.data ?? []).map(fromFavorite);
      useStore.setState((s) => ({
        ...reconcile(uid, s, { favorites: remote, prefs: w.data }),
        confirmed: [...new Set([...(s.account === null || s.account === uid ? s.confirmed : []), ...(c.data ?? []).map((r) => r.report_id)])],
        account: uid,
      }));

      let last = w.data ? JSON.stringify(toPreferences(uid, fromPreferences(w.data, useStore.getState()))) : "";
      let saved = new Set(remote.map((x) => x.id));
      const save = async () => {
        const s = useStore.getState();
        if (!live || s.account !== uid) return;
        const row = toPreferences(uid, s);
        const prefs = JSON.stringify(row);
        const add = s.favorites.filter((x) => !saved.has(x.id));
        const gone = [...saved].filter((id) => !s.favorites.some((x) => x.id === id));
        const res = await Promise.all([
          prefs !== last ? db.from("weather_preferences").upsert(row) : null,
          add.length ? db.from("favorite_locations").upsert(add.map((x) => toFavorite(uid, x)), { onConflict: "user_id,place_id", ignoreDuplicates: true }) : null,
          gone.length ? db.from("favorite_locations").delete().eq("user_id", uid).in("place_id", gone) : null,
        ]);
        if (!live) return;
        const failed = res.find((r) => r?.error)?.error;
        if (failed) return setSyncError(`${dbMessage(failed, "Your latest changes could not be saved to your account.")} Your changes are kept on this device.`);
        last = prefs;
        saved = new Set(s.favorites.map((x) => x.id));
        setSyncError(null);
        if (!changed(useStore.getState(), s)) useStore.setState({ unsynced: false });
      };
      const later = (ms: number) => { clearTimeout(timer); timer = setTimeout(() => { queue = queue.then(save); }, ms); };
      stop();
      stop = useStore.subscribe((s, before) => {
        if (fromOtherTab || !changed(s, before)) return;
        if (!s.unsynced) useStore.setState({ unsynced: true });
        later(600);
      });
      later(0);
    };
    void load();
    // After a dropped connection, load and save again.
    const retry = () => void load();
    window.addEventListener("online", retry);
    return () => { live = false; clearTimeout(timer); stop(); window.removeEventListener("online", retry); };
  }, [uid]);

  const value = useMemo(() => ({ user, ready, role, syncError }), [user, ready, role, syncError]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
