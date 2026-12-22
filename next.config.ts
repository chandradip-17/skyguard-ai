import type { NextConfig } from "next";

const dev = process.env.NODE_ENV === "development";
const origin = (u?: string) => { try { return u ? new URL(u.replace(/\{\w+\}/g, "x")).origin : ""; } catch { return ""; } };
const supabase = origin(process.env.NEXT_PUBLIC_SUPABASE_URL);
const tiles = origin(process.env.NEXT_PUBLIC_MAP_TILES);

const csp = [
  "default-src 'self'",
  // Next.js inlines its bootstrap scripts, so 'unsafe-inline' is needed while pages stay static and cacheable.
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https://tile.openstreetmap.org https://*.rainviewer.com https://gibs.earthdata.nasa.gov ${supabase} ${tiles}`,
  "font-src 'self'",
  `connect-src 'self' https://api.rainviewer.com ${supabase} ${supabase.replace(/^http/, "ws")}${dev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].map((d) => d.replace(/\s+/g, " ").trim()).join("; ");

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: csp },
        { key: "X-Content-Type-Options", value: "nosniff" },
        // OpenStreetMap asks for a referrer, so the origin is sent across sites but never the path.
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "geolocation=(self), camera=(), microphone=(), payment=()" },
        { key: "Strict-Transport-Security", value: "max-age=31536000" },
      ],
    }];
  },
};

export default nextConfig;
