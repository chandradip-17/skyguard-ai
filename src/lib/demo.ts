import { useStore, type State } from "./store";
import type { Place } from "./weather/types";

export const KOLKATA: Place = { id: "1275004", name: "Kolkata", admin: "West Bengal", country: "India", countryCode: "IN", lat: 22.56263, lon: 88.36304 };

interface Step { title: string; say: string; href: string; prepare?: Partial<State> }

export const DEMO: Step[] = [
  { title: "Open the dashboard", say: "Everything here is live. The sky behind the temperature is drawn from the real sun angle, cloud cover and rain at this place.", href: "/overview", prepare: { place: KOLKATA, placeFrom: "user", profile: "citizen" } },
  { title: "Choose any location", say: "Search any city in the world from the top bar, or use your own position. Weather, risk and warnings all follow it.", href: "/overview" },
  { title: "Read the forecast", say: "Hourly and 7-day forecasts with a table view. Every panel says whether it shows model analysis, a forecast or an estimate.", href: "/forecast" },
  { title: "Ask SKY AI", say: "Pick a question. Answers use only the data fetched for this place, in five languages, and official warnings always come first.", href: "/assistant?q=q.day" },
  { title: "See why a risk exists", say: "Official warnings sit apart from SKYGUARD estimates. Open a hazard to see its value, its thresholds and the source of each one.", href: "/alerts" },
  { title: "Test a severe scenario", say: "This is hypothetical and labelled that way. A cyclone preset is applied to today's real forecast, and the same engine rescores it.", href: "/alerts?scenario=cyclone#simulator" },
  { title: "Make it personal", say: "The farmer profile turns the same data into irrigation, spraying and crop protection advice, with the rule behind each item.", href: "/overview#for-you", prepare: { profile: "farmer" } },
  { title: "Explore the map", say: "Radar is measured, satellite imagery comes from NASA, and the coloured fields are sampled from the forecast model.", href: "/map" },
  { title: "Community reports", say: "These sample reports are labelled as demo data. Reports are never treated as official warnings, and each is checked against the forecast model.", href: "/community", prepare: { showDemoReports: true } },
];

export function enterStep(i: number): string {
  const s = DEMO[i];
  useStore.setState({ demoStep: i, ...s.prepare });
  return s.href;
}
