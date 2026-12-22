"use client";
import { LoaderCircle, LocateFixed, MapPin, Search, Star, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { api, useT } from "@/lib/hooks";
import { useStore } from "@/lib/store";
import type { Place } from "@/lib/weather/types";
import { cx, inputCls } from "../ui";

export const placeLine = (p: Place) => [p.admin, p.country].filter(Boolean).join(", ");

export async function locate(): Promise<Place> {
  if (!("geolocation" in navigator)) throw new Error("This browser cannot share a location. Search for a city instead.");
  const pos = await new Promise<GeolocationPosition>((ok, no) =>
    navigator.geolocation.getCurrentPosition(ok, (e) => no(new Error(e.code === 1 ? "Location access is blocked. Allow it in your browser or search for a city." : "Your position could not be found. Search for a city instead.")), { timeout: 10000, maximumAge: 600000 }));
  // Rounded to about 1 km before it leaves the device.
  const r = await api<{ results: Place[] }>(`/api/geocode?lat=${pos.coords.latitude.toFixed(2)}&lon=${pos.coords.longitude.toFixed(2)}`);
  return r.results[0];
}

/** Accessible combobox. Calls onPick, or changes the app's place when onPick is not given. */
export function LocationSearch({ onPick, placeholder: hint, autoFocus }: { onPick?: (p: Place) => void; placeholder?: string; autoFocus?: boolean }) {
  const t = useT();
  const placeholder = hint ?? t("ui.search");
  const { choose, favorites, lang } = useStore();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<{ q: string; list: Place[]; error?: string } | null>(null);
  const [active, setActive] = useState(-1);
  const [locating, setLocating] = useState(false);
  const [note, setNote] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  const term = q.trim();
  const searching = term.length >= 2 && found?.q !== term;

  useEffect(() => {
    if (term.length < 2) return;
    let live = true;
    const timer = setTimeout(() => {
      api<{ results: Place[] }>(`/api/geocode?q=${encodeURIComponent(term)}&lang=${lang}`)
        .then((r) => live && setFound({ q: term, list: r.results }))
        .catch((e: Error) => live && setFound({ q: term, list: [], error: e.message }));
    }, 250);
    return () => { live = false; clearTimeout(timer); };
  }, [term, lang]);

  useEffect(() => {
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, []);

  const list = term.length >= 2 ? (found?.q === term ? found.list : []) : favorites;
  const pick = (p: Place) => {
    (onPick ?? choose)(p);
    setQ(""); setOpen(false); setActive(-1); setNote("");
  };
  const gps = async () => {
    setLocating(true); setNote("");
    try { pick(await locate()); } catch (e) { setNote((e as Error).message); setOpen(true); }
    setLocating(false);
  };

  return (
    <div ref={box} className="relative w-full">
      <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
      <input
        role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list" aria-label={placeholder} aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
        className={cx(inputCls, "pl-10 pr-20")} placeholder={placeholder} value={q} autoFocus={autoFocus} autoComplete="off" maxLength={80}
        onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); setActive(-1); setNote(""); }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && list.length) { e.preventDefault(); setOpen(true); setActive((a) => (a + 1) % list.length); }
          else if (e.key === "ArrowUp" && list.length) { e.preventDefault(); setActive((a) => (a <= 0 ? list.length : a) - 1); }
          else if (e.key === "Enter") { const p = list[Math.max(0, active)]; if (p) { e.preventDefault(); pick(p); } }
          else if (e.key === "Escape") { setOpen(false); setActive(-1); }
        }} />
      <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center">
        {q && <button type="button" aria-label="Clear search" onClick={() => setQ("")} className="grid size-8 place-items-center rounded-lg text-ink-3 hover:text-ink"><X className="size-4" /></button>}
        <button type="button" aria-label="Use my current location" title="Use my current location" onClick={gps} disabled={locating} className="grid size-9 place-items-center rounded-lg text-cyan hover:bg-raised">
          {locating ? <LoaderCircle className="size-4 animate-spin" /> : <LocateFixed className="size-4" />}
        </button>
      </div>
      {open && (term.length >= 2 || favorites.length > 0 || note) && (
        <div className="absolute inset-x-0 top-full z-50 mt-2 overflow-hidden rounded-2xl border border-line-strong bg-surface shadow-2xl shadow-black/50">
          {note && <p role="alert" className="px-4 py-3 text-sm text-ink-2">{note}</p>}
          {term.length < 2 && favorites.length > 0 && <p className="px-4 pt-3 text-sm text-ink-3">Saved places</p>}
          {searching && <p className="flex items-center gap-2 px-4 py-3 text-sm text-ink-2"><LoaderCircle className="size-4 animate-spin" />Searching</p>}
          {!searching && term.length >= 2 && !list.length && <p className="px-4 py-3 text-sm text-ink-2">{found?.error ?? `No place matches “${term}”. Check the spelling or try a nearby city.`}</p>}
          <ul id={`${id}-list`} role="listbox" aria-label="Places" className="max-h-80 overflow-y-auto py-1.5">
            {list.map((p, i) => (
              <li key={p.id} id={`${id}-${i}`} role="option" aria-selected={i === active} onPointerEnter={() => setActive(i)} onClick={() => pick(p)}
                className={cx("flex cursor-pointer items-center gap-3 px-4 py-2.5", i === active && "bg-raised")}>
                {term.length < 2 ? <Star aria-hidden className="size-4 shrink-0 text-moderate" /> : <MapPin aria-hidden className="size-4 shrink-0 text-ink-3" />}
                <span className="min-w-0"><span className="block truncate">{p.name}</span><span className="block truncate text-sm text-ink-3">{placeLine(p)}</span></span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
