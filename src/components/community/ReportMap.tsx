"use client";
import type { LayerGroup, Map as LMap } from "leaflet";
import { useEffect, useRef, useState } from "react";
import { categoryLabel } from "@/lib/reports";
import type { Report } from "@/lib/store";
import { createMap, pin, type Leaflet } from "../map/leaflet";

export const STATUS_COLOR: Record<Report["status"], string> = { unverified: "var(--color-ink-3)", corroborated: "var(--color-moderate)", verified: "var(--color-low)", rejected: "var(--color-extreme)" };

export function ReportMap({ reports, center, picked, onPick, onOpen }: { reports: Report[]; center: { lat: number; lon: number }; picked: { lat: number; lon: number } | null; onPick: ((p: { lat: number; lon: number }) => void) | null; onOpen: (id: string) => void }) {
  const el = useRef<HTMLDivElement>(null);
  const ctx = useRef<{ L: Leaflet; map: LMap; pins: LayerGroup } | null>(null);
  const [ready, setReady] = useState(false);
  const cb = useRef({ onPick, onOpen });
  useEffect(() => { cb.current = { onPick, onOpen }; });
  const { lat, lon } = center;
  useEffect(() => {
    let dead = false;
    let map: LMap | null = null;
    createMap(el.current!, () => !dead, { center: [lat, lon], zoom: 11 }).then((r) => {
      if (!r) return;
      map = r.map;
      ctx.current = { ...r, pins: r.L.layerGroup().addTo(map) };
      map.on("click", (e) => { const p = e.latlng.wrap(); cb.current.onPick?.({ lat: p.lat, lon: p.lng }); });
      setReady(true);
    });
    return () => { dead = true; map?.remove(); ctx.current = null; setReady(false); };
  }, [lat, lon]);
  useEffect(() => {
    const c = ctx.current;
    if (!ready || !c) return;
    c.pins.clearLayers();
    for (const r of reports) {
      c.L.circle([r.lat, r.lon], { radius: 600, color: "transparent", fillColor: "#8ba3b9", fillOpacity: 0.18, interactive: false }).addTo(c.pins);
      c.L.marker([r.lat, r.lon], { icon: pin(c.L, STATUS_COLOR[r.status], 14), title: `${categoryLabel(r.category)}, ${r.status}`, alt: categoryLabel(r.category) }).on("click", () => cb.current.onOpen(r.id)).addTo(c.pins);
    }
    if (picked) c.L.marker([picked.lat, picked.lon], { icon: pin(c.L, "var(--color-cyan)", 18), title: "Location of your report", interactive: false }).addTo(c.pins);
  }, [ready, reports, picked]);
  return <div ref={el} role="application" aria-label={onPick ? "Map. Click to set the location of your report." : "Map of community reports"} className="z-0 h-80 w-full overflow-hidden rounded-2xl border border-line lg:h-[26rem]" />;
}
