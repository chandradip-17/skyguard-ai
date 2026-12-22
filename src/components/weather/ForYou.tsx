"use client";
import { CalendarDays, Car, CircleSlash, CloudFog, CloudRain, Droplets, GraduationCap, Info, Shirt, Sprout, ThermometerSun, ThumbsUp, TriangleAlert, Trophy, Umbrella, Wheat, SprayCan, type LucideIcon } from "lucide-react";
import { useMemo } from "react";
import { buildAdvice, PROFILES, type Verdict } from "@/lib/advice/advice";
import type { Key } from "@/lib/i18n";
import { useOfficialAlerts, useT } from "@/lib/hooks";
import type { RiskReport } from "@/lib/risk/engine";
import { useStore } from "@/lib/store";
import type { WeatherBundle } from "@/lib/weather/types";
import type { Fmt } from "@/lib/weather/units";
import { KindTag, Panel, Segmented } from "../ui";

const ICON: Record<string, LucideIcon> = { clothing: Shirt, umbrella: Umbrella, heat: ThermometerSun, outdoor: CalendarDays, rain: CloudRain, irrigation: Droplets, spraying: SprayCan, protect: Sprout, road: Car, visibility: CloudFog, commute: GraduationCap, sport: Trophy };
const MARK: Record<Verdict, { icon: LucideIcon; label: string; cls: string }> = {
  good: { icon: ThumbsUp, label: "Good", cls: "text-low" }, care: { icon: TriangleAlert, label: "Take care", cls: "text-moderate" },
  avoid: { icon: CircleSlash, label: "Avoid", cls: "text-extreme" }, info: { icon: Info, label: "Note", cls: "text-sky" },
};

export function ForYou({ b, risk, f }: { b: WeatherBundle; risk: RiskReport; f: Fmt }) {
  const t = useT();
  const { profile, set, place } = useStore();
  const { data } = useOfficialAlerts(place);
  const list = useMemo(() => buildAdvice(b, risk, profile, t, f), [b, risk, profile, t, f]);
  const warned = data?.alerts.some((a) => a.severity !== "Minor");
  return (
    <Panel id="for-you" className="scroll-mt-24" title={t("ui.forYou")} aside={<Segmented label="Profile" value={profile} onChange={(p) => set({ profile: p })} options={PROFILES.map((p) => ({ value: p, label: <span className="flex items-center gap-1.5">{p === "farmer" && <Wheat aria-hidden className="size-4" />}{t(`profile.${p}` as Key)}</span> }))} />}>
      {warned && <p className="mb-4 rounded-control border border-high/50 bg-high/10 px-4 py-3 text-sm">An official warning is active in your region. It comes before any advice below, which is based on the forecast model only.</p>}
      <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
        {list.map((a) => {
          const Icon = ICON[a.id];
          const m = MARK[a.verdict];
          return (
            <li key={a.id} className="flex gap-4">
              <Icon aria-hidden className="mt-0.5 size-6 shrink-0 text-ink-3" />
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1"><span className="font-semibold">{a.title}</span><span className="flex items-center gap-1 text-sm text-ink-2"><m.icon aria-hidden className={`size-4 ${m.cls}`} />{m.label}</span></p>
                <p className="mt-0.5 text-ink-2">{a.text}</p>
                <details className="mt-1 text-sm text-ink-3"><summary className="cursor-pointer hover:text-ink-2">Why this advice</summary><p className="mt-1">{a.rule}.</p></details>
              </div>
            </li>
          );
        })}
      </ul>
      <p className="mt-5 flex flex-wrap items-center gap-2 text-sm text-ink-3"><KindTag kind="derived" />Rules applied to the forecast. They do not know your soil, health or exact street.</p>
    </Panel>
  );
}
