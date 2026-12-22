import type { MetadataRoute } from "next";
import { SITE } from "@/lib/site";
export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/overview", "/forecast", "/map", "/assistant", "/alerts", "/community", "/compare", "/climate"].map((p) => ({ url: `${SITE}${p}`, priority: p ? 0.7 : 1 }));
}
