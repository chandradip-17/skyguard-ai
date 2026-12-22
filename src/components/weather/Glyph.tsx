import { condition } from "@/lib/weather/codes";

const Cloud = ({ y = 0, fill = "#c9dcec" }: { y?: number; fill?: string }) => (
  <path className="g-drift" transform={`translate(0 ${y})`} fill={fill} d="M9.5 23.5a5.5 5.5 0 0 1-.4-11 7.5 7.5 0 0 1 14.3-1.3 6.2 6.2 0 0 1 .6 12.3z" />
);
const Sun = ({ cx = 16, cy = 16, r = 6 }) => (
  <g>
    <g className="g-spin" stroke="#fbbf24" strokeWidth="2" strokeLinecap="round">
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i * Math.PI) / 4;
        const p = (d: number) => `${(cx + Math.cos(a) * d).toFixed(2)}`;
        const q = (d: number) => `${(cy + Math.sin(a) * d).toFixed(2)}`;
        return <line key={i} x1={p(r + 2.6)} y1={q(r + 2.6)} x2={p(r + 5)} y2={q(r + 5)} />;
      })}
    </g>
    <circle cx={cx} cy={cy} r={r} fill="#fbbf24" />
  </g>
);
const Moon = ({ x = 0, y = 0, s = 1 }) => <path transform={`translate(${x} ${y}) scale(${s})`} fill="#dbe9f6" d="M20.5 19.8A9.2 9.2 0 0 1 12.2 7.5 9.3 9.3 0 1 0 24.6 19a9 9 0 0 1-4.1.8z" />;
const Drops = ({ n = 3, len = 4, color = "#38bdf8" }) => (
  <g stroke={color} strokeWidth="2" strokeLinecap="round">
    {Array.from({ length: n }, (_, i) => <line key={i} className={`g-fall g-fall-${i + 1}`} x1={11 + i * 5} y1={25} x2={10 + i * 5} y2={25 + len} />)}
  </g>
);
const Flakes = () => <g fill="#eaf3fb">{[0, 1, 2].map((i) => <circle key={i} className={`g-fall g-fall-${i + 1}`} cx={11 + i * 5} cy={27} r="1.5" />)}</g>;

/** Animated weather illustration drawn from the WMO code. Decorative: the condition name is always written beside it. */
export function Glyph({ code, isDay = true, className = "size-8" }: { code: number; isDay?: boolean; className?: string }) {
  const c = condition(code);
  let art;
  switch (c) {
    case "clear": art = isDay ? <Sun /> : <Moon />; break;
    case "mostlyClear":
    case "partlyCloudy": art = <>{isDay ? <Sun cx={21} cy={11} r={4.5} /> : <Moon x={9} y={-4} s={0.85} />}<g transform="translate(-2 6) scale(.88)"><Cloud y={3} /></g></>; break;
    case "fog": art = <><Cloud y={-3} fill="#9fb4c7" /><g stroke="#b1c6d9" strokeWidth="2" strokeLinecap="round"><line className="g-drift" x1="7" y1="24" x2="25" y2="24" /><line x1="10" y1="28" x2="22" y2="28" /></g></>; break;
    case "drizzle": art = <><Cloud y={-2} /><Drops n={3} len={2} /></>; break;
    case "rain": case "showers": art = <><Cloud y={-2} /><Drops /></>; break;
    case "heavyRain": art = <><Cloud y={-3} fill="#9fb4c7" /><Drops len={6} /></>; break;
    case "freezingRain": art = <><Cloud y={-2} /><Drops color="#a5e8f7" /></>; break;
    case "snow": case "heavySnow": art = <><Cloud y={-2} /><Flakes /></>; break;
    case "thunder": case "hail": art = <><Cloud y={-3} fill="#8ba3b9" /><path fill="#fbbf24" d="M16.8 18.5l-4.6 6.4h3.3l-1.4 5.1 5.4-6.9h-3.5l1.9-4.6z" />{c === "hail" && <circle cx="22" cy="27" r="1.6" fill="#eaf3fb" />}</>; break;
    default: art = <><Cloud y={-3} fill="#8ba3b9" /><Cloud y={2} /></>;
  }
  return <svg viewBox="0 0 32 32" aria-hidden="true" className={className}>{art}</svg>;
}
