import { BadgeCheck, CircleHelp, Users } from "lucide-react";
import Link from "next/link";
import { AskLinks, Band, Live } from "@/components/landing/Live";
import { Logo } from "@/components/Logo";
import { btn } from "@/components/cls";
import { Out } from "@/components/ui";

const WMO = "https://wmo.int/sites/default/files/2025-10/FINAL%20VERSION%20-%20EW4All%20Brochure.pdf";

const TRUST = [
  { icon: CircleHelp, name: "Unverified", text: "Someone nearby posted it. It is compared with the weather model, and a mismatch is shown.", color: "var(--color-ink-2)" },
  { icon: Users, name: "Confirmed by others", text: "At least three other people have seen the same thing.", color: "var(--color-moderate)" },
  { icon: BadgeCheck, name: "Checked by a moderator", text: "A person has reviewed it. It is still not an official warning.", color: "var(--color-low)" },
];
const STEPS = [
  ["Collect", "Forecasts, air quality, river flow, cyclone positions and official warnings are fetched by the server and cached."],
  ["Compare", "Each hour of the next three days is compared with limits published by weather services."],
  ["Explain", "The app shows the value, the limit and the time. SKY AI turns it into plain words in five languages."],
  ["Act", "Advice fits who you are, with a checklist for the risks that are active now."],
];
const LAYERS = [
  { name: "Sources", items: [["Open-Meteo", "forecast, ERA5, air quality, rivers"], ["WMO, NWS, NDMA, GDACS", "official warnings and cyclones"], ["NASA POWER and GIBS", "climate record and satellite images"], ["RainViewer", "radar"]] },
  { name: "Next.js server", items: [["API routes", "validate, cache and rate limit"], ["SKY AI", "Claude, given only fetched data"], ["Rules engine", "answers when no AI is available"], ["Secrets", "stay on the server"]] },
  { name: "Your browser", items: [["Risk engine", "one open rule set for forecasts, what-ifs and replays"], ["Leaflet map", "seven layers, each labelled by type"], ["Guest mode", "saved on your device"], ["Supabase", "optional accounts and shared reports"]] },
];
const SOURCES = [["Open-Meteo", "https://open-meteo.com/"], ["WMO Severe Weather", "https://severeweather.wmo.int/"], ["US National Weather Service", "https://www.weather.gov/"], ["GDACS", "https://www.gdacs.org/"], ["NDMA SACHET", "https://sachet.ndma.gov.in/"], ["NASA POWER", "https://power.larc.nasa.gov/"], ["RainViewer", "https://www.rainviewer.com/"], ["OpenStreetMap", "https://www.openstreetmap.org/copyright"]];

export default function Landing() {
  return (
    <>
      <a href="#main" className="skip-link rounded-control bg-sky px-4 py-2 font-semibold text-on-sky">Skip to content</a>
      <header className="absolute inset-x-0 top-0 z-20">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
          <Link href="/" aria-label="SKYGUARD AI home" className="rounded-control"><Logo /></Link>
          <nav aria-label="Main" className="flex items-center gap-1">
            <a href="#how" className="hidden min-h-10 items-center rounded-control px-3 text-ink-2 hover:text-ink md:flex">How it works</a>
            <a href="#build" className="hidden min-h-10 items-center rounded-control px-3 text-ink-2 hover:text-ink md:flex">Architecture</a>
            <Link href="/demo" className={btn("quiet")}>Guided demo</Link>
          </nav>
        </div>
      </header>

      <main id="main">
        <Live />

        <section className="border-y border-line bg-surface/50">
          <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:py-24">
            <div><p className="font-display text-7xl font-semibold text-cyan lg:text-8xl">30%</p><p className="mt-3 max-w-md text-xl">less damage when people get 24 hours of notice before a hazard.</p></div>
            <div><p className="font-display text-7xl font-semibold text-cyan lg:text-8xl">Nearly 6×</p><p className="mt-3 max-w-md text-xl">lower disaster mortality in countries with strong early-warning systems.</p></div>
            <p className="text-sm text-ink-3 lg:col-span-2">Figures from the World Meteorological Organization, <Out href={WMO}>Early Warnings for All</Out>. They describe early warning in general, not results of this app.</p>
          </div>
        </section>

        <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:gap-16 lg:py-24">
          <div><h2 className="text-3xl font-semibold leading-tight sm:text-4xl lg:text-5xl">Ask it like a person</h2><p className="mt-4 max-w-xl text-lg text-ink-2">SKY AI answers in English, Hindi, Bengali, Spanish or French. It may use only the data fetched for your place, and official warnings always come first.</p></div>
          <AskLinks />
        </section>

        <Band title="Neighbours see what models miss" text="Community reports climb a ladder of trust. None of them is ever shown as an official warning.">
          <ol className="grid gap-4 md:grid-cols-3">{TRUST.map((s, i) => <li key={s.name} className={`border-t-2 pt-5 ${["", "md:-mt-6", "md:-mt-12"][i]}`} style={{ borderColor: s.color }}><s.icon aria-hidden className="size-8" style={{ color: s.color }} /><p className="mt-3 font-display text-xl font-semibold">{s.name}</p><p className="mt-1.5 max-w-sm text-ink-2">{s.text}</p></li>)}</ol>
          <Link href="/community" className={btn("quiet", "mt-10")}>See reports near you</Link>
        </Band>

        <section id="how" className="scroll-mt-20 border-y border-line bg-surface/50">
          <div className="mx-auto w-full max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
            <h2 className="text-3xl font-semibold sm:text-4xl lg:text-5xl">How it works</h2>
            <ol className="mt-10">{STEPS.map(([name, text], i) => <li key={name} className="grid gap-x-8 gap-y-1 border-t border-line py-6 sm:grid-cols-[3rem_12rem_minmax(0,1fr)] sm:items-baseline"><span className="tnum hidden text-ink-3 sm:block">{i + 1}</span><span className="font-display text-2xl font-semibold">{name}</span><span className="max-w-2xl text-lg text-ink-2">{text}</span></li>)}</ol>
          </div>
        </section>

        <Band id="build" title="What it is built from" text="Public data in, one open rule set, and nothing secret in the browser.">
          <div className="grid gap-x-10 gap-y-10 lg:grid-cols-3">{LAYERS.map((l) => <div key={l.name}><h3 className="border-b border-line-strong pb-3 text-xl font-semibold">{l.name}</h3><dl className="mt-4 space-y-4">{l.items.map(([k, v]) => <div key={k}><dt className="font-medium">{k}</dt><dd className="text-ink-2">{v}</dd></div>)}</dl></div>)}</div>
          <p className="mt-10 text-ink-2"><Out href="/settings#method">Read every limit the risk score uses</Out></p>
        </Band>

        <section className="mx-auto w-full max-w-6xl px-4 pb-20 sm:px-6">
          <div className="glass flex flex-wrap items-center justify-between gap-6 p-7 sm:p-10"><div><h2 className="text-3xl font-semibold">See it in nine steps</h2><p className="mt-2 max-w-lg text-lg text-ink-2">A guided tour with live weather, a labelled storm scenario and no account.</p></div><Link href="/demo" className={btn("primary", "min-h-12 px-6 text-base")}>Start the guided demo</Link></div>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto grid w-full max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div><Logo /><p className="mt-4 font-display text-2xl font-semibold">Predict. Prepare. Protect.</p><p className="mt-3 max-w-md text-ink-2">SKYGUARD estimates are not official warnings. In an emergency, follow your local authorities and call your local emergency number.</p></div>
          <div><p className="font-medium">Data sources</p><ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2.5">{SOURCES.map(([n, u]) => <li key={n}><Out href={u}>{n}</Out></li>)}</ul></div>
        </div>
      </footer>
    </>
  );
}
