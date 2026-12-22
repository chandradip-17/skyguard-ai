"use client";
import type { LayerGroup, Map as LMap, TileLayer } from "leaflet";
import { CloudRain, Cloudy, LoaderCircle, Pause, Play, Radar, Satellite, ShieldAlert, Thermometer, Wind, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, useFmt, useStatus, useT, weatherUrl } from "@/lib/hooks";
import type { Key } from "@/lib/i18n";
import { assess } from "@/lib/risk/engine";
import { useStore } from "@/lib/store";
import { condition } from "@/lib/weather/codes";
import type { Place, WeatherBundle } from "@/lib/weather/types";
import { placeLine } from "../shell/LocationSearch";
import { cx, KindTag, type Kind } from "../ui";
import { cssGradient, paintField, type FieldKey, type Grid } from "./field";
import { createMap, pin, type Leaflet } from "./leaflet";

type LayerId = "radar" | "satellite" | "temp" | "wind" | "rainfall" | "cloud" | "risk";
const LAYERS: { id: LayerId; label: string; icon: LucideIcon; kind: Kind; note: string }[] = [
  { id: "radar", label: "Rain radar", icon: Radar, kind: "radar", note: "RainViewer composite of national radars, last 2 hours. Blank areas may have no radar coverage rather than no rain." },
  { id: "satellite", label: "Satellite", icon: Satellite, kind: "satellite", note: "NASA GIBS, VIIRS on NOAA-20. One daylight pass a day, so this shows yesterday, not now." },
  { id: "temp", label: "Temperature", icon: Thermometer, kind: "analysis", note: "Sampled from the forecast model at the printed points and smoothed between them." },
  { id: "wind", label: "Wind", icon: Wind, kind: "analysis", note: "Arrows point where the wind is going. Longer arrows mean stronger wind." },
  { id: "rainfall", label: "Rain today", icon: CloudRain, kind: "forecast", note: "Total rain forecast for today in UTC, sampled and smoothed." },
  { id: "cloud", label: "Clouds", icon: Cloudy, kind: "analysis", note: "Total cloud cover from the forecast model, sampled and smoothed." },
  { id: "risk", label: "Risk zones", icon: ShieldAlert, kind: "derived", note: "Highest of rain, wind, heat, cold and snow for today. Coarse sampling: open a point for the full assessment." },
];
const isField = (l: LayerId): l is FieldKey => ["temp", "rainfall", "cloud", "risk"].includes(l);

interface Frames { host: string; radar: { past: { time: number; path: string }[] } }

export function LiveMap() {
  const t = useT();
  const f = useFmt(Intl.DateTimeFormat().resolvedOptions().timeZone);
  const status = useStatus();
  const place = useStore((s) => s.place);
  const favorites = useStore((s) => s.favorites);
  const el = useRef<HTMLDivElement>(null);
  const ctx = useRef<{ L: Leaflet; map: LMap; overlay: LayerGroup; pins: LayerGroup } | null>(null);
  const [ready, setReady] = useState(false);
  const [layer, setLayer] = useState<LayerId>("temp");
  const [grid, setGrid] = useState<{ key: string; data: Grid } | null>(null);
  const [frames, setFrames] = useState<Frames | null>(null);
  const [frame, setFrame] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState("");
  const [view, setView] = useState("");
  const [owm, setOwm] = useState(false);
  const fmt = useRef({ t, f });
  useEffect(() => { fmt.current = { t, f }; }, [t, f]);
  const meta = LAYERS.find((l) => l.id === layer)!;
  const needsGrid = isField(layer) || layer === "wind";
  const [yesterday] = useState(() => new Date(Date.now() - 86400000).toISOString().slice(0, 10));

  useEffect(() => {
    let dead = false;
    let map: LMap | null = null;
    const start = useStore.getState().place;
    createMap(el.current!, () => !dead, { center: [start?.lat ?? 20, start?.lon ?? 0], zoom: 5 }).then((r) => {
      if (!r) return;
      map = r.map;
      ctx.current = { ...r, overlay: r.L.layerGroup().addTo(map), pins: r.L.layerGroup().addTo(map) };
      const sync = () => { const b = map!.getBounds(); setView([b.getSouth(), b.getNorth(), b.getWest(), b.getEast()].map((v) => v.toFixed(2)).join()); };
      map.on("moveend", sync);
      map.on("click", (e) => void openPoint(e.latlng.lat, e.latlng.wrap().lng, e.latlng));
      sync();
      setReady(true);
    });

    /** Popups are built from DOM nodes, so names from the geocoder can never inject markup. */
    async function openPoint(lat: number, lon: number, at: { lat: number; lng: number }) {
      const { L } = ctx.current!;
      const box = document.createElement("div");
      box.setAttribute("aria-live", "polite");
      box.textContent = "Loading this point";
      const pop = L.popup({ minWidth: 220 }).setLatLng(at).setContent(box).openOn(map!);
      const line = (text: string, css = "") => { const p = document.createElement("div"); p.textContent = text; p.style.cssText = css; box.append(p); };
      try {
        const [geo, b] = await Promise.all([api<{ results: Place[] }>(`/api/geocode?lat=${lat}&lon=${lon}`), api<WeatherBundle>(weatherUrl({ lat, lon }))]);
        const { t, f } = fmt.current;
        const p = geo.results[0];
        const risk = assess(b);
        box.textContent = "";
        line(p.name, "font-weight:600;font-size:16px");
        if (placeLine(p)) line(placeLine(p), "color:var(--color-ink-3)");
        if (b.current) line(`${f.temp(b.current.temp)}, ${t(`cond.${condition(b.current.code)}`).toLowerCase()}`, "margin-top:6px");
        line(`Highest risk in 72 hours: ${t(`hazard.${risk.top.id}` as Key).toLowerCase()}, ${t(`level.${risk.level}`).toLowerCase()} (SKYGUARD estimate)`);
        const go = document.createElement("button");
        go.type = "button";
        go.textContent = "Use this place";
        go.style.cssText = "margin-top:10px;min-height:36px;padding:0 14px;border-radius:10px;background:var(--color-sky);color:var(--color-on-sky);font-weight:600;cursor:pointer";
        go.onclick = () => { useStore.getState().choose(p); pop.close(); };
        box.append(go);
      } catch (e) {
        box.textContent = (e as Error).message;
      }
      pop.update();
    }
    return () => { dead = true; map?.remove(); ctx.current = null; };
  }, []);

  // Follow the chosen place.
  useEffect(() => {
    if (ready && place) ctx.current!.map.setView([place.lat, place.lon], Math.max(5, ctx.current!.map.getZoom()));
  }, [ready, place]);

  useEffect(() => {
    const c = ctx.current;
    if (!ready || !c) return;
    c.pins.clearLayers();
    for (const p of favorites.filter((x) => x.id !== place?.id)) c.L.marker([p.lat, p.lon], { icon: pin(c.L, "var(--color-moderate)", 12), title: `${p.name}, saved place`, alt: p.name }).on("click", () => useStore.getState().choose(p)).addTo(c.pins);
    if (place) c.L.marker([place.lat, place.lon], { icon: pin(c.L, "var(--color-cyan)"), title: place.name, alt: `${place.name}, selected place`, interactive: false }).addTo(c.pins);
  }, [ready, place, favorites]);

  useEffect(() => {
    if (!needsGrid || !view) return;
    let live = true;
    const [s, n, w, e] = view.split(",");
    const timer = setTimeout(() => {
      api<Grid>(`/api/grid?${new URLSearchParams({ s: String(Math.max(-85, +s)), n: String(Math.min(85, +n)), w, e })}`)
        .then((data) => { if (live) { setGrid({ key: view, data }); setError(""); } })
        .catch((x: Error) => live && setError(x.message));
    }, 450);
    return () => { live = false; clearTimeout(timer); };
  }, [view, needsGrid]);

  useEffect(() => {
    if (layer !== "radar" || frames) return;
    let live = true;
    fetch("https://api.rainviewer.com/public/weather-maps.json").then((r) => (r.ok ? r.json() : Promise.reject())).then((d: Frames) => { if (live) { setFrames(d); setFrame(d.radar.past.length - 1); setError(""); } }).catch(() => live && setError("The radar service did not answer. No radar is shown."));
    return () => { live = false; };
  }, [layer, frames]);

  useEffect(() => {
    if (!playing || !frames) return;
    const id = setInterval(() => setFrame((i) => (i + 1) % frames.radar.past.length), 700);
    return () => clearInterval(id);
  }, [playing, frames]);

  useEffect(() => {
    const c = ctx.current;
    if (!ready || !c) return;
    const { L, overlay } = c;
    const old = overlay.getLayers();
    const clear = () => old.forEach((x) => overlay.removeLayer(x));
    if (layer === "radar") {
      const fr = frames?.radar.past[frame];
      if (!fr) return clear();
      const tile: TileLayer = L.tileLayer(`${frames!.host}${fr.path}/256/{z}/{x}/{y}/2/1_1.png`, { opacity: 0.75, maxNativeZoom: 7, attribution: 'Radar &copy; <a href="https://www.rainviewer.com/">RainViewer</a>' });
      // Swap only once the new frame has loaded, so playback does not flicker.
      tile.once("load", clear);
      setTimeout(clear, 1500);
      overlay.addLayer(tile);
      return;
    }
    clear();
    if (layer === "satellite") {
      overlay.addLayer(L.tileLayer(`https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/VIIRS_NOAA20_CorrectedReflectance_TrueColor/default/${yesterday}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`, { opacity: 0.85, maxNativeZoom: 9, attribution: 'Imagery: <a href="https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api">NASA GIBS</a>' }));
      return;
    }
    if (owm && status?.openweather) {
      const name = { temp: "temp_new", cloud: "clouds_new", rainfall: "precipitation_new", wind: "wind_new", risk: "" }[layer];
      if (name) { overlay.addLayer(L.tileLayer(`/api/tiles/${name}/{z}/{x}/{y}`, { opacity: 0.7, maxNativeZoom: 12, attribution: '&copy; <a href="https://openweathermap.org/">OpenWeatherMap</a>' })); return; }
    }
    if (!grid) return;
    if (isField(layer)) {
      const img = paintField(grid.data, layer);
      if (img) overlay.addLayer(L.imageOverlay(img.url, img.bounds, { interactive: false, className: "map-field" }));
      if (layer === "temp" || layer === "rainfall") {
        for (const p of grid.data.points) {
          if (layer === "rainfall" && p.rain < 0.5) continue;
          const s = document.createElement("span");
          s.textContent = layer === "temp" ? f.deg(p.temp) : f.rain(p.rain);
          s.style.cssText = "font:600 12px var(--font-sans);color:var(--color-ink);text-shadow:0 1px 3px var(--color-bg);white-space:nowrap";
          overlay.addLayer(L.marker([p.lat, p.lon], { icon: L.divIcon({ html: s, className: "map-pin", iconSize: [48, 16] }), interactive: false, keyboard: false }));
        }
      }
    } else {
      for (const p of grid.data.points) {
        const len = 10 + Math.min(22, p.wind / 2.6);
        const d = document.createElement("div");
        d.style.cssText = `width:36px;height:36px;transform:rotate(${p.dir + 180}deg)`;
        d.innerHTML = `<svg viewBox="-18 -18 36 36" width="36" height="36" fill="none" stroke="${p.wind >= 65 ? "var(--color-extreme)" : p.wind >= 40 ? "var(--color-moderate)" : "var(--color-cyan)"}" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"><path d="M0 ${len / 2}V${-len / 2}M-4 ${-len / 2 + 5}L0 ${-len / 2}L4 ${-len / 2 + 5}"/></svg>`;
        overlay.addLayer(L.marker([p.lat, p.lon], { icon: L.divIcon({ html: d, className: "map-pin", iconSize: [36, 36] }), interactive: false, keyboard: false }));
      }
    }
  }, [ready, layer, grid, frames, frame, f, yesterday, owm, status?.openweather]);

  const busy = needsGrid ? grid?.key !== view && !error : layer === "radar" && !frames && !error;
  const legend = isField(layer) && { temp: [f.temp(-25), f.temp(16), f.temp(44)], rainfall: [f.rain(0), f.rain(75), f.rain(150)], cloud: ["0%", "50%", "100%"], risk: [t("level.LOW"), t("level.HIGH"), t("level.EXTREME")] }[layer];

  return (
    <div className="glass overflow-hidden">
      <div role="group" aria-label="Map layer" className="no-scrollbar flex gap-1.5 overflow-x-auto border-b border-line p-2.5">
        {LAYERS.map((l) => (
          <button key={l.id} type="button" aria-pressed={layer === l.id} onClick={() => { setLayer(l.id); setError(""); setPlaying(false); }}
            className={cx("flex min-h-10 shrink-0 items-center gap-2 rounded-control px-3 text-sm transition-colors duration-150", layer === l.id ? "bg-raised font-medium text-ink" : "text-ink-2 hover:bg-raised/50 hover:text-ink")}>
            <l.icon aria-hidden className={cx("size-4", layer === l.id && "text-cyan")} />{l.label}
          </button>
        ))}
      </div>
      <div className="relative">
        <div ref={el} className="z-0 h-[62dvh] min-h-96 w-full" role="application" aria-label="Weather map. Click any point for its weather." />
        {busy && <p role="status" className="absolute left-3 top-3 z-10 flex items-center gap-2 rounded-control bg-surface/90 px-3 py-2 text-sm"><LoaderCircle aria-hidden className="size-4 animate-spin" />Loading {meta.label.toLowerCase()}</p>}
        {error && <p role="alert" className="absolute left-3 top-3 z-10 max-w-xs rounded-control border border-moderate/60 bg-surface/95 px-3 py-2 text-sm">{meta.label} is unavailable. {error}</p>}
      </div>
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line p-4">
        {layer === "radar" && frames && (
          <div className="flex min-w-64 flex-1 items-center gap-3">
            <button type="button" aria-label={playing ? "Pause radar" : "Play radar"} onClick={() => setPlaying(!playing)} className="grid size-11 shrink-0 place-items-center rounded-full bg-sky text-on-sky hover:bg-cyan">{playing ? <Pause className="size-5" /> : <Play className="size-5" />}</button>
            <input type="range" aria-label="Radar time" min={0} max={frames.radar.past.length - 1} value={frame} aria-valuetext={f.time((frames.radar.past[frame]?.time ?? 0) * 1000)} onChange={(e) => { setPlaying(false); setFrame(+e.target.value); }} className="h-10 flex-1 accent-sky" />
            <span className="tnum w-14 text-sm">{f.time((frames.radar.past[frame]?.time ?? 0) * 1000)}</span>
          </div>
        )}
        {legend && !owm && (
          <div className="w-56"><div aria-hidden className="h-2.5 rounded-full" style={{ backgroundImage: cssGradient(layer as FieldKey) }} /><div className="tnum mt-1 flex justify-between text-xs text-ink-2">{legend.map((x) => <span key={x}>{x}</span>)}</div></div>
        )}
        {status?.openweather && !["radar", "satellite", "risk"].includes(layer) && <label className="flex min-h-10 items-center gap-2 text-sm text-ink-2"><input type="checkbox" className="size-4 accent-sky" checked={owm} onChange={(e) => setOwm(e.target.checked)} />Use OpenWeatherMap tiles</label>}
        <p className="min-w-64 flex-[2] text-sm text-ink-2"><KindTag kind={meta.kind} /> <span className="ml-1">{meta.note}{layer === "satellite" && ` Image date: ${yesterday}.`}</span></p>
      </div>
    </div>
  );
}
