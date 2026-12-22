"use client";
import { ArrowDown, ArrowUp, Droplets, Star } from "lucide-react";
import { ahead, daySummary } from "@/lib/advice/advice";
import { moonPhase, sunElevation } from "@/lib/geo";
import { useNow, useT } from "@/lib/hooks";
import { useStore } from "@/lib/store";
import { condition, skyKind } from "@/lib/weather/codes";
import type { Place, WeatherBundle } from "@/lib/weather/types";
import type { Fmt } from "@/lib/weather/units";
import { placeLine } from "../shell/LocationSearch";
import { cx, KindTag } from "../ui";
import { Glyph } from "./Glyph";
import { SkyScene } from "./SkyScene";

export function Hero({ place, b, f }: { place: Place; b: WeatherBundle; f: Fmt }) {
  const t = useT();
  const now = useNow();
  const { favorites, toggleFavorite, placeFrom } = useStore();
  const c = b.current;
  const today = b.days[0];
  if (!c || !today) return null;
  const saved = favorites.some((p) => p.id === place.id);
  // Rounded so the canvas is rebuilt only when the sky has visibly changed.
  const sun = Math.round(sunElevation(now, b.lat, b.lon));
  return (
    <section aria-label={`Weather now in ${place.name}`} className="relative isolate flex min-h-[23rem] flex-col justify-between overflow-hidden rounded-panel border border-line">
      <div className="absolute inset-0 -z-10"><SkyScene sun={sun} cloud={c.cloud} kind={skyKind(c.code)} rate={c.precip * 4} wind={c.wind} moon={moonPhase(now, b.lat)} /><div className="absolute inset-0 bg-gradient-to-r from-bg/70 via-bg/25 to-transparent" /></div>
      <div className="p-5 sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold sm:text-3xl">{place.name}</h1>
            <p className="text-ink-2">{placeLine(place)}</p>
            {placeFrom === "timezone" && <p className="mt-1 text-sm text-ink-2">Guessed from your time zone. Search or share your location to change it.</p>}
          </div>
          <button type="button" onClick={() => toggleFavorite(place)} aria-pressed={saved} aria-label={saved ? `Remove ${place.name} from saved places` : `Save ${place.name}`} className="grid size-11 shrink-0 place-items-center rounded-full bg-bg/50 hover:bg-bg/80"><Star className={cx("size-5", saved ? "fill-moderate text-moderate" : "text-ink")} /></button>
        </div>
        <div className="mt-5 flex flex-wrap items-end gap-x-6 gap-y-2">
          <p className="font-display text-8xl font-light leading-none sm:text-9xl">{f.deg(c.temp)}</p>
          <div className="pb-1.5">
            <p className="text-xl font-medium">{t(`cond.${condition(c.code)}`)}</p>
            <p className="text-ink-2">{t("ui.feels")} {f.deg(c.feels)}</p>
            <p className="tnum flex gap-3 text-ink-2"><span className="flex items-center gap-1"><ArrowUp aria-label="High" className="size-4" />{f.deg(today.tmax)}</span><span className="flex items-center gap-1"><ArrowDown aria-label="Low" className="size-4" />{f.deg(today.tmin)}</span></p>
          </div>
        </div>
        <p className="mt-4 flex flex-wrap items-center gap-2 text-sm text-ink-2"><KindTag kind="analysis" />{t("ui.updated", { time: f.time(c.epoch) })}</p>
      </div>
      <p className="max-w-2xl px-5 pb-5 text-lg sm:px-7">{daySummary(b, place.name, t, f, now)}</p>
      <ol aria-label={t("ui.next24")} tabIndex={0} className="no-scrollbar flex overflow-x-auto border-t border-line bg-bg/55 backdrop-blur-md">
        {ahead(b, 24, now).map((h) => (
          <li key={h.epoch} className="tnum flex min-w-[4.25rem] flex-1 flex-col items-center gap-1 px-2 py-3 text-sm">
            <span className="whitespace-nowrap text-ink-2">{f.hour(h.epoch)}</span>
            <Glyph code={h.code} isDay={h.isDay} className="size-7" />
            <span className="font-semibold">{f.deg(h.temp)}</span>
            <span className={cx("flex items-center gap-0.5 text-xs", (h.precipProb ?? 0) >= 20 ? "text-sky" : "text-ink-3")}><Droplets aria-hidden className="size-3" />{h.precipProb ?? "n/a"}{h.precipProb !== null && "%"}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
