# Hackathon presentation

Eight slides, about four minutes, with the demo in the middle.

## 1. SKYGUARD AI
Predict. Prepare. Protect.
Weather intelligence that protects what matters.

## 2. The problem
A forecast says "180 mm of rain". Few people know if that means carry an umbrella or leave the house.
- 24 hours' notice of a hazard can cut the damage by 30%.
- Countries with strong early-warning systems have nearly six times lower disaster mortality.

Source: [WMO, Early Warnings for All brochure](https://wmo.int/sites/default/files/2025-10/FINAL%20VERSION%20-%20EW4All%20Brochure.pdf).

## 3. The idea
Take open data, compare it with published limits, and explain the result in plain words, for this place and this person.

## 4. Live demo
Follow [DEMO_SCRIPT.md](DEMO_SCRIPT.md).

## 5. What is new here
- **Explainable risk.** Each level shows its value, its threshold and the source. No black box.
- **One engine, three uses.** Forecast, what-if and replay of past disasters.
- **Grounded AI.** The server builds the facts. Code, not the model, puts official warnings first.
- **Community trust ladder.** Unverified, corroborated, verified. Never official.

## 6. How it is built
Next.js, a tested risk engine in TypeScript, nine open data services, Claude for language, Supabase for accounts and shared reports. It works with no keys, so any community can run it.

## 7. What we do not claim
- The scores are not validated predictions.
- On past events the engine rated Amphan and Kerala Extreme, but the UK heat record and the Texas freeze only Moderate.
- Forecast cells are kilometres wide, not streets.

## 8. Next
1. Regional heat and cold limits, tested against many past events.
2. Push alerts by SMS and messaging apps for people without the app open.
3. Translations reviewed by native speakers.
4. A pilot with one local disaster office.

## Likely questions

**How is this different from a weather app?** It explains the risk and the evidence, and gives steps for your situation.

**Can the AI hallucinate a warning?** It gets only fetched facts, and official warnings are placed first by code. Language models can still make mistakes, so the source data sits beside each answer.

**How accurate is it?** The forecast comes from national weather models. Our levels are thresholds on top. We have run four past events as a sanity check, not a validation study.

**What does it cost to run?** The weather data is free for non-commercial use. Claude is billed per answer and is optional.
