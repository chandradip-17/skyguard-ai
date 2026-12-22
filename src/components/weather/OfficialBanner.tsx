"use client";
import { ArrowRight, Megaphone } from "lucide-react";
import Link from "next/link";
import { useFmt, useOfficialAlerts } from "@/lib/hooks";
import type { Place } from "@/lib/weather/types";
import { btn, KindTag } from "../ui";

/** Official warnings lead the page. They outrank the app's own estimates. */
export function OfficialBanner({ place, timezone }: { place: Place; timezone: string }) {
  const { data } = useOfficialAlerts(place);
  const f = useFmt(timezone);
  const list = data?.alerts.filter((a) => a.severity !== "Minor") ?? [];
  const a = list.find((x) => x.relevance === "here") ?? list[0];
  if (!a) return null;
  return (
    <section aria-label="Official warning" className="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-panel border border-high/60 bg-high/12 p-4 sm:px-6">
      <Megaphone aria-hidden className="size-6 shrink-0 text-high" />
      <div className="min-w-0 flex-1 basis-72">
        <p className="flex flex-wrap items-center gap-2 font-semibold">{a.event}<KindTag kind="official" /></p>
        <p className="text-sm text-ink-2">
          {a.relevance === "here" ? "Covers or names your area." : "In your region. Check whether it covers you."} Issued by {a.issuer}{a.ends ? `, until ${f.when(Date.parse(a.ends))}` : ""}.
        </p>
      </div>
      <Link href="/alerts" className={btn("quiet")}>{list.length > 1 ? `Read all ${list.length} warnings` : "Read the warning"}<ArrowRight aria-hidden className="size-4" /></Link>
    </section>
  );
}
