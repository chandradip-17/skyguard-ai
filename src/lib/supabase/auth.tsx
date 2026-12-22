"use client";
import type { User } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { MAX_FAVORITES, useStore, type State } from "../store";
import type { Place } from "../weather/types";
import { supabase } from "./client";

interface Auth { user: User | null; ready: boolean; role: "user" | "moderator"; syncError: string | null }
const Ctx = createContext<Auth>({ user: null, ready: true, role: "user", syncError: null });
export const useAuth = () => useContext(Ctx);

type Prefs = Pick<State, "units" | "lang" | "profile" | "notify">;
const pick = (s: State): Prefs => ({ units: s.units, lang: s.lang, profile: s.profile, notify: s.notify });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(!supabase);
  const [role, setRole] = useState<Auth["role"]>("user");
  const [syncError, setSyncError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_e, session) => {
      setUser(session?.user ?? null);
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
    (async () => {
      const [p, f] = await Promise.all([
        db.from("profiles").select("role, preferences").eq("id", uid).maybeSingle(),
        db.from("favorites").select("place").order("created_at"),
      ]);
      if (!live) return;
      if (p.error || f.error) return setSyncError("Your saved settings could not be loaded. Changes stay on this device for now.");
      setRole(p.data?.role === "moderator" ? "moderator" : "user");
      const remote = (f.data ?? []).map((r) => r.place as Place);
      useStore.setState((s) => ({
        ...((p.data?.preferences ?? {}) as Partial<Prefs>),
        // Places saved as a guest are kept and merged into the account.
        favorites: [...remote, ...s.favorites.filter((x) => !remote.some((y) => y.id === x.id))].slice(0, MAX_FAVORITES),
      }));

      let last = "";
      let saved = new Set(remote.map((x) => x.id));
      const save = async () => {
        const s = useStore.getState();
        const prefs = JSON.stringify(pick(s));
        const now = new Set(s.favorites.map((x) => x.id));
        const add = s.favorites.filter((x) => !saved.has(x.id));
        const gone = [...saved].filter((id) => !now.has(id));
        const jobs: PromiseLike<{ error: unknown }>[] = [];
        if (prefs !== last) jobs.push(db.from("profiles").update({ preferences: JSON.parse(prefs) }).eq("id", uid));
        if (add.length) jobs.push(db.from("favorites").upsert(add.map((place) => ({ user_id: uid, place_id: place.id, place }))));
        if (gone.length) jobs.push(db.from("favorites").delete().eq("user_id", uid).in("place_id", gone));
        if (!jobs.length) return;
        const res = await Promise.all(jobs);
        if (!live) return;
        if (res.some((r) => r.error)) return setSyncError("Your latest changes are saved on this device but not in your account yet.");
        last = prefs;
        saved = now;
        setSyncError(null);
      };
      await save();
      stop = useStore.subscribe(() => { clearTimeout(timer); timer = setTimeout(save, 1200); });
      if (!live) stop();
    })();
    return () => { live = false; clearTimeout(timer); stop(); };
  }, [uid]);

  const value = useMemo(() => ({ user, ready, role, syncError }), [user, ready, role, syncError]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
