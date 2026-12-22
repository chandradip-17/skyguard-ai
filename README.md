# SKYGUARD AI

**Predict. Prepare. Protect.** SKYGUARD turns live weather data into risk levels you can check, plain-language answers, and preparation steps for the place you care about.

It runs with no keys and no account. Clone it, start it, and every weather screen shows live data.

## What it does

| Area | What you get |
| --- | --- |
| Overview | Current conditions, a 72-hour risk timeline, 7-day outlook, and advice for everyday life, farming, travel or school |
| Forecast | Hourly and daily charts, each with a table view |
| Live map | Rain radar, NASA satellite imagery, temperature, wind, rain, cloud and risk layers. Click any point for its weather and risk |
| SKY AI | Questions in English, Hindi, Bengali, Spanish or French, answered only from the data fetched for that place |
| Weather alerts | Official warnings, kept apart from SKYGUARD estimates. Every estimate shows its value, its thresholds and their source |
| What-if simulator | Change rain, heat, wind, humidity or storm distance and watch the same engine rescore the forecast. Always labelled hypothetical |
| Disaster replay | The engine run on past weather for four real events |
| Community reports | Hazard reports with a photo, corroboration by neighbours, moderation, and a comparison with the forecast model |
| Compare cities | Up to four places side by side |
| Climate insights | Past years of temperature and rain for a place |
| Guided demo | Nine steps for judges, at `/demo`. No account needed |

## Honest by design

- Every figure is tagged: model analysis, forecast, SKYGUARD estimate, official, historical, hypothetical or demo data.
- Risk levels are **not** official warnings and have **not** been scientifically validated. They compare a forecast with thresholds, most of them published by weather services. The full table is in the app under Settings.
- Three rules are our own heuristics and say so in the app: the flood step after heavy rain, the cyclone distance tiers, and the cold limits for warm countries.
- In the replay, the engine rates Cyclone Amphan and the 2018 Kerala floods Extreme, but the 2022 UK heat record and the 2021 Texas freeze only Moderate. One worldwide limit understates heat and cold where buildings are not made for them. Regional limits are the first thing to improve.
- A forecast cell covers roughly 1 to 25 km. The app never presents it as a street-level prediction.
- If a source fails, the app says so. It never fills the gap with invented values.

## Quick start

You need Node.js 22 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. For the judge tour, open http://localhost:3000/demo.

```bash
npm test          # risk engine, server, assistant and database rules
npm run lint
npm run build
```

## Configuration

Copy `.env.example` to `.env.local`. Every value is optional.

| Variable | Turns on | Without it |
| --- | --- | --- |
| `ANTHROPIC_API_KEY` | SKY AI answers written by Claude | A built-in rules engine answers from the same live data, and says so |
| `ANTHROPIC_MODEL` | Another Claude model | `claude-opus-5-6` |
| `SKY_AI_PROVIDER` | `claude` forces Claude, `off` disables it | Claude is used when a key is set |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Accounts, synced settings, shared reports | Guest mode. Settings and reports stay on the device |
| `OPENWEATHER_API_KEY` | An extra OpenWeatherMap overlay on the map, with the key kept on the server | The built-in map layers are used |
| `NEXT_PUBLIC_MAP_TILES`, `NEXT_PUBLIC_MAP_ATTRIBUTION` | Another basemap | OpenStreetMap tiles, which are meant for light use only |
| `NEXT_PUBLIC_SITE_URL` | Correct link previews on your own domain | Vercel's address |

### SKY AI

```bash
ant auth login   # or set ANTHROPIC_API_KEY, ant CLI: https://platform.claude.com/docs/en/cli-sdks-libraries/cli/quickstart
```

With `ant auth login`, also set `SKY_AI_PROVIDER=claude`. On a deployed server, use a key in the host's secret store.

The default model, Claude Opus 5.6, needs 30-day data retention on your Anthropic organization. If a safety filter declines a question, the API's own fallback model answers instead.

### Supabase

1. Create a project at https://supabase.com and copy its URL and publishable key into `.env.local`. A legacy anon key works too, as `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Never put a secret or service-role key there: the build refuses to run with one.
2. Open the SQL editor and run the files in `supabase/migrations` in order of their names. They create the tables, row-level security, the photo bucket and realtime. To repeat them later, run all of them in the same order.
3. Under Authentication, URL Configuration, set the Site URL to your live address and add `http://localhost:3000/**` and `https://your-domain/**` as redirect URLs. Email links return to `/auth/callback`.
4. For real users, set up your own SMTP server under Authentication, Emails. The built-in sender is only meant for testing.
5. Restart the dev server, or rebuild, so the new values are used.
6. To make someone a moderator, run this in the SQL editor:

```sql
update profiles set role = 'moderator' where id = 'their-user-id';
```

| Table | Holds | Who can read it |
| --- | --- | --- |
| `profiles` | Name, avatar link and role, created on sign-up | The owner |
| `favorite_locations` | Saved places, one row per place | The owner |
| `weather_preferences` | Units, language, advice profile, notification choices | The owner |
| `community_reports` | Hazard reports. The status starts as unverified and only the database or a moderator changes it | Everyone, without the author for guests |
| `report_confirmations` | Who confirmed which report | The owner |

Sessions are kept in cookies. `src/proxy.ts` renews them, and every page stays open to guests.

## Deploy to Vercel

1. Push the project to a Git repository and import it at https://vercel.com/new. No build settings need changing.
2. Add the variables you want from the table above. `NEXT_PUBLIC_` values are read at build time, so redeploy after changing them.
3. Open `/demo` on the deployed address as a smoke test.

The rate limiter keeps its counts in memory, so on serverless hosting each instance counts on its own. Before a public launch, move it to a shared store and set a spending limit on your Anthropic account.

## Architecture

```mermaid
flowchart LR
  subgraph Sources
    OM[Open-Meteo: forecast, air, river, ERA5]
    OF[NWS, NDMA, WMO, GDACS: warnings and cyclones]
    NP[NASA POWER: climate record]
    TI[RainViewer, NASA GIBS, OpenStreetMap: tiles]
  end
  subgraph Server[Next.js server]
    API[API routes: validate, cache, rate limit]
    AI[SKY AI: Claude or rules]
  end
  subgraph Browser
    RE[Risk engine]
    UI[Screens and map]
  end
  OM --> API
  OF --> API
  NP --> API
  TI --> UI
  API --> AI
  API --> RE --> UI
  AI --> UI
  UI <--> SB[(Supabase: optional accounts and reports)]
```

- `src/lib/risk` is the engine. Thresholds are data with a source, and one function scores forecasts, what-ifs and replays.
- `src/lib/server` fetches and normalizes each source. Secrets stay here.
- `src/lib/ai` builds the facts SKY AI may use. The server fetches them itself and never trusts figures sent by the browser.
- `supabase/migrations` enforces permissions in the database, not only in the interface.

## Data sources

[Open-Meteo](https://open-meteo.com), [NASA POWER](https://power.larc.nasa.gov), [NASA GIBS](https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api), [GDACS](https://www.gdacs.org), [US National Weather Service](https://www.weather.gov), [NDMA SACHET](https://sachet.ndma.gov.in), [WMO Severe Weather Information Centre](https://severeweather.wmo.int), [RainViewer](https://www.rainviewer.com) and [OpenStreetMap](https://www.openstreetmap.org/copyright). Open-Meteo's free service is for non-commercial use. Check each provider's terms before a commercial launch.

## Known limits

- Official warnings cover only the feeds above. No result does not mean no warning, and the app says this.
- Browser notifications work while SKYGUARD is open in a tab. There is no background push.
- The Hindi, Bengali, Spanish and French texts have not been reviewed by native speakers. Longer explanations stay in English.
- The Claude and OpenWeatherMap connections need your own accounts and have not been exercised against live accounts. The database rules are tested on an in-memory Postgres, and the account flow against a local stand-in for Supabase.
