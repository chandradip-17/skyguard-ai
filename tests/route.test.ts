import { describe, expect, it, vi } from "vitest";
import type { OfficialAlert } from "@/lib/weather/types";
import { METRIC } from "@/lib/weather/units";
import { bundle } from "./helpers";

const alerts = vi.hoisted(() => ({ list: [] as unknown[] }));
vi.mock("@/lib/server/weather", () => ({ getWeather: async () => bundle({}, () => ({})) }));
vi.mock("@/lib/server/alerts", () => ({ getOfficialAlerts: async () => ({ alerts: alerts.list }) }));
vi.mock("@/lib/ai/provider", () => ({
  describeFailure: () => "failed",
  activeProvider: () => async function* () { yield "It looks calm. "; yield "Enjoy your walk."; },
}));
const { POST } = await import("@/app/api/assistant/route");

const ask = async () => {
  const res = await POST(new Request("http://localhost/api/assistant", { method: "POST", body: JSON.stringify({ question: "Can I go out?", units: METRIC, place: { name: "Testville", lat: 10, lon: 10 } }) }));
  return { engine: res.headers.get("x-sky-engine"), text: await res.text() };
};

describe("assistant route with an AI model", () => {
  it("streams the model's answer unchanged when there is no warning", async () => {
    alerts.list = [];
    expect(await ask()).toEqual({ engine: "claude", text: "It looks calm. Enjoy your walk." });
  });
  it("puts an official warning above the model's answer even if the model ignores it", async () => {
    alerts.list = [{ id: "1", event: "Cyclone warning", issuer: "Test Met Office", relevance: "here", severity: "Extreme", headline: "Cyclone near the coast", description: "Stay indoors.", instruction: "Follow local orders." } as Partial<OfficialAlert>];
    const { text } = await ask();
    expect(text).toMatch(/^\*\*Official warning:\*\* Test Met Office .*Cyclone warning/);
    expect(text.endsWith("It looks calm. Enjoy your walk.")).toBe(true);
  });
});
