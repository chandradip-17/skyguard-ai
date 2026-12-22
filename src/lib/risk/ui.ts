import { CloudFog, CloudLightning, CloudRain, Flame, Snowflake, ThermometerSnowflake, Tornado, Waves, Wind, Haze, type LucideIcon } from "lucide-react";
import type { Level } from "./engine";
import type { HazardId } from "./thresholds";

export const HAZARD_ICON: Record<HazardId, LucideIcon> = {
  rain: CloudRain, flood: Waves, thunderstorm: CloudLightning, wind: Wind, cyclone: Tornado, heat: Flame, cold: ThermometerSnowflake, snow: Snowflake, fog: CloudFog, air: Haze,
};
export const LEVEL_VAR: Record<Level, string> = { LOW: "var(--color-low)", MODERATE: "var(--color-moderate)", HIGH: "var(--color-high)", EXTREME: "var(--color-extreme)" };
