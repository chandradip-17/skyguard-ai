import type { Map as LMap, MapOptions } from "leaflet";
import "leaflet/dist/leaflet.css";

export type Leaflet = typeof import("leaflet");

/** Leaflet touches window on import, so it is only loaded in the browser. */
export async function createMap(el: HTMLElement, alive: () => boolean, opts: MapOptions): Promise<{ L: Leaflet; map: LMap } | null> {
  const mod = await import("leaflet");
  // The component may have unmounted while Leaflet was loading.
  if (!alive()) return null;
  const L = ((mod as unknown as { default?: Leaflet }).default ?? mod) as Leaflet;
  const map = L.map(el, { zoomControl: false, minZoom: 2, maxZoom: 14, worldCopyJump: true, ...opts });
  L.control.zoom({ position: "bottomright" }).addTo(map);
  // Any raster provider works here, for example Mapbox or CARTO with a key restricted to your domain.
  const custom = process.env.NEXT_PUBLIC_MAP_TILES;
  L.tileLayer(custom || "https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
    className: custom ? "" : "osm-dark",
    attribution: process.env.NEXT_PUBLIC_MAP_ATTRIBUTION || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
  }).addTo(map);
  return { L, map };
}

export function pin(L: Leaflet, color: string, size = 18) {
  const el = document.createElement("span");
  el.setAttribute("aria-hidden", "true");
  el.style.cssText = `display:block;width:${size}px;height:${size}px;border-radius:50%;background:${color};border:3px solid var(--color-bg);outline:2px solid ${color}`;
  return L.divIcon({ html: el, className: "map-pin", iconSize: [size + 6, size + 6] });
}
