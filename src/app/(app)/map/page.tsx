import type { Metadata } from "next";
import { LiveMap } from "@/components/map/LiveMap";
import { PageHead } from "@/components/ui";

export const metadata: Metadata = { title: "Live map" };
export const instant = false;
export default function Page() {
  return <><PageHead title="Live map">Pick a layer, then click anywhere for the weather and risk at that point.</PageHead><LiveMap /></>;
}
