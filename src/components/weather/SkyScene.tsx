"use client";
import { useEffect, useRef } from "react";

export interface SkyProps {
  /** Solar elevation in degrees at the place, now. */
  sun: number;
  cloud: number;
  kind: "none" | "rain" | "snow" | "fog";
  /** Millimetres per hour. */
  rate: number;
  wind: number;
  /** 0 new, 0.5 full. Values above 0.5 light the left side. */
  moon?: number;
}

type RGB = [number, number, number];
/** Sky colour stops by solar elevation: top, middle, horizon. Kept dark enough for white text. */
const KEYS: [number, RGB, RGB, RGB][] = [
  [-18, [4, 10, 22], [7, 19, 38], [13, 33, 58]],
  [-6, [8, 20, 42], [20, 42, 78], [74, 66, 96]],
  [0, [13, 34, 66], [44, 72, 112], [176, 104, 78]],
  [8, [14, 52, 94], [36, 100, 148], [150, 142, 130]],
  [30, [12, 62, 112], [26, 108, 164], [86, 156, 196]],
];
const mix = (a: RGB, b: RGB, k: number): RGB => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * k) as RGB;
const css = (c: RGB) => `rgb(${c.map(Math.round).join(" ")})`;

function palette(sun: number, cloud: number) {
  const s = Math.max(-18, Math.min(30, sun));
  let i = 0;
  while (i < KEYS.length - 2 && s > KEYS[i + 1][0]) i++;
  const [a, b] = [KEYS[i], KEYS[i + 1]];
  const k = (s - a[0]) / (b[0] - a[0]);
  const day = Math.max(0, Math.min(1, (s + 8) / 20));
  const grey: RGB = [18 + 44 * day, 32 + 52 * day, 50 + 58 * day];
  return [1, 2, 3].map((n) => css(mix(mix(a[n] as RGB, b[n] as RGB, k), grey, (cloud / 100) * 0.72)));
}

/** The sky over the chosen place, drawn from its real sun angle, cloud cover, rain rate and wind. */
export function SkyScene({ sun, cloud, kind, rate, wind, moon = 0.5 }: SkyProps) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    const g = cv?.getContext("2d");
    if (!cv || !g) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const [top, mid, low] = palette(sun, cloud);
    const day = Math.max(0, Math.min(1, (sun + 6) / 14));
    let w = 0, h = 0, raf = 0, last = 0, visible = true;
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

    const puff = document.createElement("canvas");
    puff.width = puff.height = 128;
    const pg = puff.getContext("2d")!;
    const tone = Math.round(62 + 88 * day);
    const grad = pg.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, `rgb(${tone} ${tone + 12} ${tone + 24} / .5)`);
    grad.addColorStop(1, `rgb(${tone} ${tone + 12} ${tone + 24} / 0)`);
    pg.fillStyle = grad;
    pg.fillRect(0, 0, 128, 128);

    const stars = Array.from({ length: 110 }, () => ({ x: rnd(), y: rnd() * 0.75, r: 0.4 + rnd() * 1.1, p: rnd() * 6.3 }));
    const clouds = Array.from({ length: Math.round((cloud / 100) * 9) }, () => ({
      x: rnd() * 1.3 - 0.15, y: 0.02 + rnd() * 0.42, s: 0.5 + rnd() * 0.8, v: 0.5 + rnd() * 0.6,
      blobs: Array.from({ length: 7 }, () => [rnd() * 260 - 130, rnd() * 50 - 25, 110 + rnd() * 130]),
    }));
    const count = kind === "rain" ? Math.min(260, 70 + rate * 26) : kind === "snow" ? 110 : 0;
    const drops = Array.from({ length: Math.round(count) }, () => ({ x: rnd(), y: rnd(), z: 0.5 + rnd() * 0.5 }));

    const size = () => {
      const dpr = Math.min(1.5, devicePixelRatio || 1);
      w = cv.clientWidth;
      h = cv.clientHeight;
      cv.width = w * dpr;
      cv.height = h * dpr;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (ms: number) => {
      const s = ms / 1000;
      const bg = g.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, top); bg.addColorStop(0.6, mid); bg.addColorStop(1, low);
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);

      const starA = Math.max(0, Math.min(1, (-sun - 4) / 8)) * (1 - cloud / 115);
      if (starA > 0.02) {
        g.fillStyle = "#eaf3fb";
        for (const st of stars) {
          g.globalAlpha = starA * (0.45 + 0.4 * Math.sin(s * 0.9 + st.p));
          g.beginPath(); g.arc(st.x * w, st.y * h, st.r, 0, 6.3); g.fill();
        }
        g.globalAlpha = 1;
      }

      // One disc: the sun when it is up, the moon at its real phase at night. Position follows the sun's height, not true azimuth.
      const veil = 1 - (cloud / 100) * 0.8;
      const dx = w * 0.84;
      const dy = sun > -4 ? h * (0.78 - Math.min(1, (sun + 4) / 60) * 0.6) : h * 0.18;
      const R = sun > -4 ? 34 : 22;
      const halo = g.createRadialGradient(dx, dy, R * 0.6, dx, dy, R * 6);
      halo.addColorStop(0, sun > -4 ? `rgb(255 226 160 / ${0.42 * veil})` : `rgb(205 225 245 / ${0.16 * veil})`);
      halo.addColorStop(1, "rgb(255 226 160 / 0)");
      g.fillStyle = halo;
      g.fillRect(0, 0, w, h);
      // Thick cloud hides the disc completely, as it does outside.
      g.globalAlpha = Math.max(0, Math.min(1, (96 - cloud) / 45));
      g.beginPath();
      if (sun > -4) {
        g.fillStyle = "#ffe9b8";
        g.arc(dx, dy, R, 0, 6.3);
        g.fill();
      } else {
        g.fillStyle = "rgb(150 175 200 / .13)";
        g.arc(dx, dy, R, 0, 6.3);
        g.fill();
        const k = Math.cos(2 * Math.PI * moon);
        g.save();
        g.translate(dx, dy);
        if (moon > 0.5) g.scale(-1, 1);
        g.fillStyle = "#eef4fa";
        g.beginPath();
        g.arc(0, 0, R, -Math.PI / 2, Math.PI / 2);
        g.ellipse(0, 0, Math.abs(k) * R, R, 0, Math.PI / 2, -Math.PI / 2, k > 0);
        g.fill();
        g.restore();
      }
      g.globalAlpha = 1;

      const drift = 0.0022 * (1 + wind / 25);
      for (const c of clouds) {
        const x = (((c.x + s * drift * c.v + 0.3) % 1.6) - 0.3) * w;
        for (const [bx, by, bs] of c.blobs) g.drawImage(puff, x + (bx - bs / 2) * c.s, c.y * h + (by - bs / 2) * c.s, bs * c.s * 1.5, bs * c.s);
      }

      if (kind === "rain") {
        const lean = Math.min(0.5, wind / 90);
        g.strokeStyle = "rgb(176 216 245 / .5)";
        g.lineWidth = 1.1;
        g.beginPath();
        for (const d of drops) {
          const y = ((d.y + s * 0.95 * d.z) % 1.1) * h - 10;
          const x = ((d.x + lean * (y / h)) % 1) * w;
          const l = 13 * d.z;
          g.moveTo(x, y); g.lineTo(x + lean * l, y + l);
        }
        g.stroke();
      } else if (kind === "snow") {
        g.fillStyle = "rgb(240 247 253 / .85)";
        for (const d of drops) {
          const y = ((d.y + s * 0.07 * d.z) % 1.05) * h;
          const x = (d.x + Math.sin(s * 0.7 + d.y * 20) * 0.012) * w;
          g.beginPath(); g.arc(x, y, 1 + d.z * 1.5, 0, 6.3); g.fill();
        }
      } else if (kind === "fog") {
        for (let i = 0; i < 4; i++) {
          const y = h * (0.35 + i * 0.17);
          const fog = g.createLinearGradient(0, y - 60, 0, y + 60);
          fog.addColorStop(0, "rgb(170 190 208 / 0)"); fog.addColorStop(0.5, "rgb(170 190 208 / .17)"); fog.addColorStop(1, "rgb(170 190 208 / 0)");
          g.fillStyle = fog;
          g.fillRect(0, y - 60 + Math.sin(s * 0.2 + i) * 8, w, 120);
        }
      }
    };

    const loop = (ms: number) => {
      raf = requestAnimationFrame(loop);
      if (ms - last < 33) return;
      last = ms;
      draw(ms);
    };
    const run = () => {
      cancelAnimationFrame(raf);
      if (!still && visible && !document.hidden) raf = requestAnimationFrame(loop);
    };
    size();
    draw(still ? 4000 : performance.now());
    run();
    const ro = new ResizeObserver(() => { size(); draw(still ? 4000 : performance.now()); });
    ro.observe(cv);
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); });
    io.observe(cv);
    document.addEventListener("visibilitychange", run);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); io.disconnect(); document.removeEventListener("visibilitychange", run); };
  }, [sun, cloud, kind, rate, wind, moon]);

  return <canvas ref={ref} aria-hidden="true" className="absolute inset-0 size-full" />;
}
