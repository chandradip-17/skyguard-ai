"use client";
import { ArrowRight, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { ahead, buildAdvice, PROFILES, type Profile } from "@/lib/advice/advice";
import { KOLKATA } from "@/lib/demo";
import { moonPhase, sunElevation } from "@/lib/geo";
import { useFmt, useHydrated, useNow, useT, useWeather } from "@/lib/hooks";
import type { Key } from "@/lib/i18n";
import { explain } from "@/lib/risk/explain";
import { levelOf } from "@/lib/risk/engine";
import { LEVEL_VAR } from "@/lib/risk/ui";
import { useStore } from "@/lib/store";
import { condition, skyKind } from "@/lib/weather/codes";
import type { Place } from "@/lib/weather/types";
import { btn, Button, cx, KindTag, LevelBadge, Segmented, Skeleton } from "../ui";
import { Glyph } from "../weather/Glyph";
import { RiskHorizon } from "../weather/RiskHorizon";
import { SkyScene } from "../weather/SkyScene";

const CITIES: Place[] = [
  KOLKATA,
  { id: "2643743", name: "London", country: "United Kingdom", countryCode: "GB", lat: 51.50853, lon: -0.12574 },
  { id: "1850147", name: "Tokyo", country: "Japan", countryCode: "JP", lat: 35.6895, lon: 139.69171 },
  { id: "5128581", name: "New York", country: "United States", countryCode: "US", lat: 40.71427, lon: -74.00597 },
  { id: "184745", name: "Nairobi", country: "Kenya", countryCode: "KE", lat: -1.28333, lon: 36.81667 },
];
const HOURS = 72;

/** Opens on the city whose sun is closest to the horizon this hour, where the live sky is most worth seeing. */
const goldenCity = (at: number) => CITIES.map((c) => ({ c, d: Math.abs(sunElevation(at, c.lat, c.lon) - 8) })).sort((a, b) => a.d - b.d)[0].c;

/** Hero, live risk and advice sections. They share one city, so changing it changes the whole page. */
export function Live() {
  const hydrated = useHydrated();
  const t = useT();
  const [chosen, setCity] = useState<Place | null>(null);
  const now = useNow();
  const city = chosen ?? (now ? goldenCity(Math.floor(now / 3600000) * 3600000) : CITIES[0]);
  const [hour, setHour] = useState(0);
  const [profile, setProfile] = useState<Profile>("farmer");
  const w = useWeather(hydrated ? city : null);
  const f = useFmt(w.bundle?.timezone);
  const b = w.bundle;
  const risk = w.risk;
  const hours = b ? ahead(b, HOURS) : [];
  const h = hours[Math.min(hour, hours.length - 1)];
  const scores = h && risk?.timeline.find((p) => p.epoch === h.epoch)?.scores;
  const level = scores && levelOf(Math.max(...Object.values(scores)));
  const sun = h ? Math.round(sunElevation(h.epoch + (hour === 0 ? 0 : 1800000), city.lat, city.lon)) : -10;

  return (
    <>
      <section aria-label="Introduction" className="relative isolate flex min-h-[min(54rem,100svh)] flex-col justify-end overflow-hidden pt-20">
        <div className="absolute inset-0 -z-10">
          <SkyScene sun={sun} cloud={h?.cloud ?? 25} kind={h ? skyKind(h.code) : "none"} rate={h?.precip ?? 0} wind={h?.wind ?? 8} moon={h ? moonPhase(h.epoch, city.lat) : 0.3} />
          <div className="absolute inset-0 bg-gradient-to-t from-bg via-bg/35 to-bg/30" />
        </div>
        <div className="mx-auto w-full max-w-6xl px-4 pb-8 sm:px-6">
          <h1 className="max-w-4xl text-[2.6rem] font-semibold leading-[1.05] sm:text-6xl lg:text-7xl">Weather Intelligence That Protects What Matters.</h1>
          <p className="mt-5 max-w-xl text-lg text-ink sm:text-xl">Understand the atmosphere. Anticipate the risks. Make smarter decisions.</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href="/overview" className={btn("primary", "min-h-12 px-6 text-base")}>Explore Live Weather<ArrowRight aria-hidden className="size-5" /></Link>
            <Link href="/assistant" className={btn("quiet", "min-h-12 px-6 text-base")}><Sparkles aria-hidden className="size-5 text-cyan" />Meet SKY AI</Link>
          </div>

          <div className="glass mt-10 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Segmented label="City" value={hydrated ? city.id : ""} onChange={(id) => { setCity(CITIES.find((c) => c.id === id)!); setHour(0); }} options={CITIES.map((c) => ({ value: c.id, label: c.name }))} />
              <KindTag kind="forecast" />
            </div>
            {w.error ? <div className="mt-4 flex flex-wrap items-center gap-3"><p role="alert" className="text-ink-2">{w.error.message}</p><Button onClick={w.retry}>Try again</Button></div> : !h || !b || !level ? <Skeleton className="mt-4 h-24 rounded-2xl" /> : (
              <div className="mt-4 grid items-center gap-x-8 gap-y-4 md:grid-cols-[auto_minmax(0,1fr)]">
                <div className="flex items-center gap-4 md:min-w-80">
                  <Glyph code={h.code} isDay={h.isDay} className="size-14 shrink-0" />
                  <p className="font-display text-5xl font-light">{f.deg(h.temp)}</p>
                  <div><p className="font-medium">{t(`cond.${condition(h.code)}`)}</p><p className="tnum text-sm text-ink-2">{f.when(h.epoch)} in {city.name}</p></div>
                </div>
                <div>
                  <div aria-hidden className="flex h-6 items-end gap-px">
                    {hours.map((x, i) => { const s = risk!.timeline.find((p) => p.epoch === x.epoch)?.scores; const m = s ? Math.max(...Object.values(s)) : 0; return <span key={x.epoch} className="flex-1 rounded-sm" style={{ height: `${25 + m * 0.75}%`, backgroundColor: LEVEL_VAR[levelOf(m)], opacity: i === hour ? 1 : 0.55 }} />; })}
                  </div>
                  <input type="range" min={0} max={hours.length - 1} value={hour} onChange={(e) => setHour(+e.target.value)} aria-label="Move through the next 72 hours" aria-valuetext={`${f.when(h.epoch)}, ${f.temp(h.temp)}, ${t(`cond.${condition(h.code)}`)}`} className="h-9 w-full accent-sky" />
                  <p className="flex flex-wrap items-center justify-between gap-2 text-sm text-ink-2">Drag to move the sky through the next 72 hours<LevelBadge level={level} /></p>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <Band id="risk" title="A risk you can check, not just a colour" text="Every level comes with the number behind it, the limit it crossed and the source of that limit.">
        {b && risk ? (
          <div className="glass p-5 sm:p-7">
            <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-3"><LevelBadge level={risk.level} big /><p className="min-w-0 flex-1 basis-72 text-lg">{city.name}: {t(`hazard.${risk.top.id}` as Key).toLowerCase()}. {explain(risk.top, t, f)}</p><KindTag kind="derived" /></div>
            <RiskHorizon risk={risk} f={f} limit={5} />
            <p className="mt-4 text-sm text-ink-3">Calculated from the Open-Meteo forecast fetched at {f.time(b.fetchedAt)}. Not an official warning and not a validated prediction.</p>
          </div>
        ) : <Skeleton className="h-80" />}
      </Band>

      <Band title="The same forecast, four different answers" text="A farmer, a traveler and a student need different things from one sky.">
        <Segmented label="Advice for" value={profile} onChange={setProfile} options={PROFILES.map((p) => ({ value: p, label: t(`profile.${p}`) }))} />
        {b && risk ? (
          <dl className="mt-6 grid gap-x-10 gap-y-7 sm:grid-cols-2" aria-live="polite">
            {buildAdvice(b, risk, profile, t, f).slice(0, 4).map((a) => <div key={a.id} className={cx("border-t pt-4", a.verdict === "avoid" ? "border-extreme" : a.verdict === "care" ? "border-moderate" : "border-line-strong")}><dt className="font-display text-xl font-semibold">{a.title}</dt><dd className="mt-1.5 text-ink-2">{a.text}</dd></div>)}
          </dl>
        ) : <Skeleton className="mt-6 h-48" />}
        <p className="mt-6 text-sm text-ink-3">Live advice for {city.name}, from fixed rules applied to the forecast.</p>
      </Band>
    </>
  );
}

export function Band({ id, title, text, children }: { id?: string; title: string; text?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-16 sm:px-6 lg:py-24">
      <h2 className="max-w-3xl text-3xl font-semibold leading-tight sm:text-4xl lg:text-5xl">{title}</h2>
      {text && <p className="mb-9 mt-4 max-w-2xl text-lg text-ink-2">{text}</p>}
      {children}
    </section>
  );
}

const QS: Key[] = ["q.umbrella", "q.travel", "q.farm", "q.heat"];
export function AskLinks() {
  const hydrated = useHydrated();
  const place = useStore((s) => s.place);
  const t = useT();
  return <ul className="space-y-2.5">{QS.map((k) => <li key={k}><Link href={`/assistant?q=${k}`} className="flex min-h-12 items-center justify-between gap-3 rounded-2xl border border-line bg-surface/70 px-5 py-3 transition-colors duration-150 hover:border-sky">{t(k)}<ArrowRight aria-hidden className="size-4 shrink-0 text-ink-3" /></Link></li>)}<li className="pt-1 text-sm text-ink-3">Opens SKY AI with live data for {hydrated && place ? place.name : "your city"}.</li></ul>;
}
