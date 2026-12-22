import { ImageResponse } from "next/og";

export const alt = "SKYGUARD AI: weather intelligence that protects what matters";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  const bars = [14, 14, 18, 30, 48, 70, 92, 100, 96, 74, 50, 30, 18, 14, 14, 14];
  const color = (h: number) => (h > 85 ? "#ef4444" : h > 60 ? "#fb923c" : h > 28 ? "#fbbf24" : "#2b4159");
  return new ImageResponse(
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "linear-gradient(170deg, #0d3e70 0%, #0d1b2a 55%, #07111f 100%)", color: "#eaf3fb" }}>
      <div style={{ display: "flex", fontSize: 34, fontWeight: 700 }}>SKYGUARD AI</div>
      <div style={{ display: "flex", flexDirection: "column" }}><div style={{ fontSize: 76, lineHeight: 1.05, maxWidth: 980 }}>Weather intelligence that protects what matters</div><div style={{ marginTop: 24, fontSize: 32, color: "#b1c6d9" }}>Predict. Prepare. Protect.</div></div>
      <div style={{ display: "flex", alignItems: "flex-end", height: 90 }}>{bars.map((h, i) => <div key={i} style={{ width: 58, marginRight: 6, height: `${h}%`, background: color(h), borderRadius: 4 }} />)}</div>
    </div>,
    size,
  );
}
