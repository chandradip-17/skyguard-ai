"use client";
import { CircleCheck, CircleDashed, Star, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { LocationSearch, placeLine } from "@/components/shell/LocationSearch";
import { Button, ButtonLink, cx, EmptyState, inputCls, Out, PageHead, Panel, Segmented, Toggle } from "@/components/ui";
import { PROFILES } from "@/lib/advice/advice";
import { clearChat } from "@/lib/chat";
import { enterStep } from "@/lib/demo";
import { useFmt, useStatus, useT } from "@/lib/hooks";
import { LANGS, type Key } from "@/lib/i18n";
import { factorValue } from "@/lib/risk/explain";
import { factorDefs, type FactorKey } from "@/lib/risk/thresholds";
import { MAX_FAVORITES, useStore, type NoticeKind } from "@/lib/store";
import { useAuth } from "@/lib/supabase/auth";
import { supabase } from "@/lib/supabase/client";

const NOTICES: { id: NoticeKind; label: string; hint: string }[] = [
  { id: "severe", label: "Severe weather", hint: "Wind, storm, cyclone, cold, snow, fog or air estimates rise" },
  { id: "rain", label: "Rain", hint: "The heavy rain or flood estimate rises above Low" },
  { id: "temperature", label: "Temperature change", hint: "Tomorrow is at least 7 °C warmer or colder than today" },
  { id: "heat", label: "Heat", hint: "The heat estimate rises above Low" },
  { id: "forecast", label: "Forecast change", hint: "The forecast for tomorrow has shifted since the last check" },
  { id: "saved", label: "Saved places", hint: "All of the above for the other places you saved" },
];

const Row = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => (
  <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line py-4 last:border-0 last:pb-0"><div><p>{label}</p>{hint && <p className="text-sm text-ink-3">{hint}</p>}</div>{children}</div>
);

export function SettingsView() {
  const t = useT();
  const s = useStore();
  const up = (u: Partial<typeof s.units>) => s.set({ units: { ...useStore.getState().units, ...u } });
  const router = useRouter();
  useEffect(() => { if (location.hash) document.querySelector(location.hash)?.scrollIntoView(); }, []);
  return (
    <>
      <PageHead title="Settings">Changes save as you make them.</PageHead>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-5">
          <Panel title="Language and units">
            <Row label="Language" hint="Menus, risk text, advice and SKY AI answers. Longer explanations stay in English."><select aria-label="Language" value={s.lang} onChange={(e) => s.set({ lang: e.target.value as typeof s.lang })} className={cx(inputCls, "w-40")}>{LANGS.map((l) => <option key={l.id} value={l.id}>{l.label}</option>)}</select></Row>
            <Row label="Temperature"><Segmented label="Temperature unit" value={s.units.temp} onChange={(temp) => up({ temp })} options={[{ value: "C", label: "°C" }, { value: "F", label: "°F" }]} /></Row>
            <Row label="Wind"><Segmented label="Wind unit" value={s.units.wind} onChange={(wind) => up({ wind })} options={[{ value: "kmh", label: "km/h" }, { value: "ms", label: "m/s" }, { value: "mph", label: "mph" }, { value: "kn", label: "knots" }]} /></Row>
            <Row label="Rain"><Segmented label="Rain unit" value={s.units.rain} onChange={(rain) => up({ rain })} options={[{ value: "mm", label: "mm" }, { value: "in", label: "inches" }]} /></Row>
            <Row label="Clock"><Segmented label="Clock" value={s.units.clock} onChange={(clock) => up({ clock })} options={[{ value: "24", label: "24-hour" }, { value: "12", label: "12-hour" }]} /></Row>
          </Panel>
          <Panel title="Who the advice is for">
            <div className="grid grid-cols-2 gap-2">{PROFILES.map((p) => <button key={p} type="button" aria-pressed={s.profile === p} onClick={() => s.set({ profile: p })} className={cx("min-h-12 rounded-2xl border px-4 text-left transition-colors duration-150", s.profile === p ? "border-sky bg-raised font-medium" : "border-line text-ink-2 hover:border-line-strong")}>{t(`profile.${p}`)}</button>)}</div>
          </Panel>
          <Places />
        </div>
        <div className="space-y-5">
          <Account />
          <Notifications />
          <Services />
          <Panel title="This device">
            <Row label="Guided demo" hint="A 9-step walk through the app"><Button onClick={() => router.push(enterStep(0))}>Start the demo</Button></Row>
            <Row label="Clear saved data" hint="Removes settings, places, reports and notifications here, and signs you out"><Button onClick={() => { if (!confirm("Clear everything SKYGUARD saved on this device? This cannot be undone.")) return; void supabase?.auth.signOut({ scope: "local" }); localStorage.removeItem("skyguard-checklist"); useStore.setState(useStore.getInitialState(), true); clearChat(); router.push("/overview"); }}><Trash2 aria-hidden className="size-4" />Clear</Button></Row>
          </Panel>
        </div>
      </div>
      <Method />
    </>
  );
}

function Places() {
  const { favorites, toggleFavorite, choose, place } = useStore();
  return (
    <Panel title="Saved places" className="relative z-10" aside={<span className="tnum text-sm text-ink-3">{favorites.length} of {MAX_FAVORITES}</span>}>
      <LocationSearch placeholder="Save another place" onPick={(p) => { if (!favorites.some((x) => x.id === p.id)) toggleFavorite(p); }} />
      {favorites.length === 0 ? <EmptyState icon={Star} title="No saved places yet">Save home, work or family towns to watch them all.</EmptyState> : (
        <ul className="mt-3 divide-y divide-line">{favorites.map((p) => <li key={p.id} className="flex items-center gap-3 py-2.5"><div className="min-w-0 flex-1"><p className="truncate">{p.name}</p><p className="truncate text-sm text-ink-3">{placeLine(p)}</p></div>{p.id === place?.id ? <span className="text-sm text-ink-3">Showing now</span> : <Button variant="ghost" onClick={() => choose(p)}>Show</Button>}<button type="button" aria-label={`Remove ${p.name}`} onClick={() => toggleFavorite(p)} className="grid size-10 place-items-center rounded-lg text-ink-3 hover:bg-raised hover:text-ink"><Trash2 className="size-4" /></button></li>)}</ul>
      )}
    </Panel>
  );
}

function Account() {
  const { user, role, syncError } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const leave = async () => {
    setBusy(true); setError("");
    const failed = (await supabase?.auth.signOut({ scope: "local" }))?.error;
    if (failed) setError("You could not be signed out. Check your connection and try again.");
    setBusy(false);
  };
  return (
    <Panel id="account" title="Account" className="scroll-mt-24">
      {user ? (
        <>
          <p>Signed in as <span className="font-medium">{user.email}</span>{role === "moderator" && ", moderator"}</p>
          <p className={cx("mt-1 text-sm", syncError ? "text-moderate" : "text-ink-3")} role={syncError ? "alert" : undefined}>{syncError ?? "Settings and saved places sync to your account."}</p>
          <Button className="mt-4" disabled={busy} onClick={() => void leave()}>Sign out</Button>
          {error && <p role="alert" className="mt-3 text-sm text-moderate">{error}</p>}
        </>
      ) : (
        <><p className="text-ink-2">You are using SKYGUARD as a guest. {supabase ? "Everything works, and your data stays on this device. An account syncs it and lets you share reports." : "Everything is saved on this device. Accounts are off because no database is connected."}</p>{supabase && <ButtonLink href="/login" variant="primary" className="mt-4">Sign in or create an account</ButtonLink>}</>
      )}
    </Panel>
  );
}

function Notifications() {
  const { notify, browserNotify, set } = useStore();
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">(() => ("Notification" in window ? Notification.permission : "unsupported"));
  const on = browserNotify && perm === "granted";
  const say = perm === "unsupported" ? "This browser does not support notifications. The in-app list still works." : perm === "denied" ? "Blocked in your browser. Allow notifications for this site in the browser settings, then come back." : on ? "On. They appear only while SKYGUARD is open in a tab." : "Off. Turning this on asks your browser for permission.";
  const toggle = async (v: boolean) => {
    if (!v) return set({ browserNotify: false });
    const p = await Notification.requestPermission();
    setPerm(p);
    set({ browserNotify: p === "granted" });
  };
  return (
    <Panel id="notifications" title="Notifications" className="scroll-mt-24">
      <p className="mb-3 text-ink-2">SKYGUARD checks every 10 minutes while it is open. There is no background or push service, so a closed tab cannot warn you. Never rely on it as your only alarm.</p>
      <Toggle label="Browser notifications for High and Extreme" hint={say} checked={on} disabled={perm === "unsupported" || perm === "denied"} onChange={(v) => void toggle(v)} />
      <p className="mt-4 border-t border-line pt-4 font-medium">In-app list</p>
      {NOTICES.map((n) => <Toggle key={n.id} label={n.label} hint={n.hint} checked={notify[n.id]} onChange={(v) => set({ notify: { ...notify, [n.id]: v } })} />)}
    </Panel>
  );
}

function Services() {
  const s = useStatus();
  const rows: [string, boolean | undefined, string, string][] = [
    ["Weather, air quality and floods", true, "Open-Meteo, no key needed", ""],
    ["Official warnings", true, "WMO, GDACS, US NWS and India NDMA public feeds", ""],
    ["AI answers", s?.ai, "Claude is connected", "No key set. SKY AI uses its built-in rules"],
    ["Accounts and shared reports", s?.supabase, "Supabase is connected", "Not connected. Data stays on this device"],
    ["Extra map tiles", s?.openweather, "OpenWeatherMap is connected", "Not connected. The map uses its other layers"],
  ];
  return (
    <Panel title="Connected services">
      <ul className="space-y-3">{rows.map(([name, ok, yes, no]) => <li key={name} className="flex gap-3">{ok ? <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-low" /> : <CircleDashed aria-hidden className="mt-0.5 size-5 shrink-0 text-ink-3" />}<div><p>{name}</p><p className="text-sm text-ink-3">{ok === undefined ? "Checking" : ok ? yes : no}</p></div></li>)}</ul>
    </Panel>
  );
}

const GROUPS: { hazard: Key; keys: FactorKey[]; note?: string }[] = [
  { hazard: "hazard.rain", keys: ["rain1h", "rain24h"], note: "24-hour limits depend on climate: these are for your current place." },
  { hazard: "hazard.flood", keys: ["pluvial"], note: "Rivers are also compared with their own 2, 5 and 20-year flood levels from GloFAS." },
  { hazard: "hazard.thunderstorm", keys: ["cape"], note: "A forecast thunderstorm is Moderate, and hail or strong storm energy raises it. Energy without a storm in the forecast never goes above Moderate." },
  { hazard: "hazard.wind", keys: ["gust"] },
  { hazard: "hazard.cyclone", keys: ["cycloneKm"] },
  { hazard: "hazard.heat", keys: ["heatIndex"] },
  { hazard: "hazard.cold", keys: ["windChill", "minTemp"], note: "The air temperature limits apply only within 35 degrees of the equator." },
  { hazard: "hazard.snow", keys: ["snow24h"] },
  { hazard: "hazard.fog", keys: ["visibility"] },
  { hazard: "hazard.air", keys: ["aqi"] },
];

function Method() {
  const t = useT();
  const f = useFmt();
  const lat = useStore((s) => s.place?.lat ?? 0);
  const defs = factorDefs(lat);
  return (
    <Panel id="method" title="How the risk score works" className="mt-5 scroll-mt-24">
      <div className="grid max-w-5xl gap-x-10 gap-y-3 text-ink-2 lg:grid-cols-2">
        <p>For each hazard, SKYGUARD takes the worst value in the next 72 hours and compares it with three limits. The score is 25, 50 and 75 exactly at those limits, with a straight line in between. The highest hazard sets the overall level.</p>
        <p>The score is a transparent rule, not a trained or validated prediction model. It does not know your building, drainage, slope or health. When data is missing, the hazard is marked as not assessed instead of Low.</p>
      </div>
      <div className="mt-6 overflow-x-auto" tabIndex={0} role="region" aria-label="Thresholds">
        <table className="tnum w-full min-w-[40rem] text-left text-sm">
          <thead><tr className="text-ink-2">{["Hazard and measure", t("level.MODERATE"), t("level.HIGH"), t("level.EXTREME"), "Where the limits come from"].map((h) => <th key={h} scope="col" className="pb-3 pr-4 font-medium last:w-2/5 last:pr-0">{h}</th>)}</tr></thead>
          {GROUPS.map((g) => (
            <tbody key={g.hazard} className="border-t border-line">
              {g.keys.map((k, i) => { const d = defs[k]; return <tr key={k}><th scope="row" className="py-2.5 pr-4 align-top font-normal">{i === 0 && <span className="block font-semibold">{t(g.hazard)}</span>}<span className="text-ink-2">{d.label}</span></th>{d.t.map((v) => <td key={v} className="whitespace-nowrap py-2.5 pr-4 align-bottom">{factorValue({ ...d, key: k }, v, f)}</td>)}<td className="py-2.5 align-bottom text-ink-2">{d.official ? <Out href={d.url}>{d.source}</Out> : d.source}</td></tr>; })}
              {g.note && <tr><td colSpan={5} className="pb-3 text-ink-3">{g.note}</td></tr>}
            </tbody>
          ))}
        </table>
      </div>
    </Panel>
  );
}
