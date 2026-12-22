import { buildAdvice, daySummary, type Advice, type Profile } from "../advice/advice";
import { translator, localeOf, type Key, type Lang } from "../i18n";
import { explain, precautions } from "../risk/explain";
import { condition } from "../weather/codes";
import { formatter } from "../weather/units";
import type { Grounding } from "./context";

export type Intent = "umbrella" | "commute" | "travel" | "farm" | "heat" | "air" | "clothing" | "outdoor" | "tomorrow" | "prepare" | "risk" | "day";

/** Ordered: the first match wins, so specific intents come before general ones. */
const WORDS: [Intent, RegExp][] = [
  ["prepare", /prepar|checklist|emergenc|kit\b|evacuat|तैयारी|आपात|প্রস্তুতি|জরুরি|urgence|préparer/i],
  ["farm", /farm|crop|irrigat|spray|harvest|sow|खेती|फसल|सिंचाई|किसान|চাষ|ফসল|সেচ|কৃষ|cultiv|campo\b|cosecha|riego|agricol|récolte|irrig/i],
  ["commute", /commut|school|office|to work|सफर|स्कूल|যাতায়াত|স্কুল|trayecto|escuela|trajet|école/i],
  ["umbrella", /umbrella|rain|drizzl|\bwet\b|छाता|बारिश|ছাতা|বৃষ্টি|paraguas|lluvia|llover|lloverá|parapluie|pluie|pleuvoir/i],
  ["travel", /travel|driv|road|trip|flight|train|यात्रा|सड़क|গাড়ি|যাত্রা|রাস্তা|viaj|carretera|conducir|voyag|route|conduire/i],
  ["heat", /heat|\bhot\b|warm|लू|गर्मी|তাপ|গরম|calor|canicul|chaleur/i],
  ["air", /air qual|aqi|pollut|smog|हवा की गुणवत्ता|वायु|प्रदूषण|বায়ু|দূষণ|calidad del aire|contamina|qualité de l|pollu/i],
  ["clothing", /wear|cloth|jacket|coat|पहन|कपड़े|পরব|পোশাক|ropa|poner|habill|vêtement/i],
  ["outdoor", /outdoor|outside|sport|run\b|picnic|play|cricket|football|बाहर|खेल|বাইরে|খেলা|aire libre|deporte|dehors|plein air/i],
  ["risk", /risk|danger|warn|alert|storm|cyclone|flood|safe|खतरा|चेतावनी|तूफान|बाढ़|ঝুঁকি|সতর্ক|ঝড়|বন্যা|riesgo|peligro|tormenta|risque|alerte|orage/i],
  ["tomorrow", /tomorrow|कल|আগামীকাল|mañana|demain/i],
];

export const detectIntent = (q: string): Intent => WORDS.find(([, re]) => re.test(q))?.[0] ?? "day";

/** Official warnings lead every answer, whoever writes it: a global model can miss what a local forecaster has already seen. */
export function officialLead(g: Grounding, lang: Lang): string | null {
  const near = g.alerts?.filter((a) => a.relevance !== "country" && a.severity !== "Minor") ?? [];
  const a = near.find((x) => x.relevance === "here") ?? near[0];
  return a ? translator(lang)(a.relevance === "here" ? "chat.warning" : "chat.warningRegion", { issuer: a.issuer, event: a.event }) : null;
}

/** Deterministic answer built from the same data and advice rules the dashboard uses. */
export function ruleAnswer(question: string, lang: Lang, g: Grounding): string {
  const t = translator(lang);
  const f = formatter(g.units, localeOf(lang), g.bundle.timezone);
  const intent = detectIntent(question);
  const by = (p: Profile, ids: string[]) => {
    const all = buildAdvice(g.bundle, g.risk, p, t, f);
    return ids.flatMap((id) => all.filter((a) => a.id === id));
  };
  const line = (a: Advice) => `**${a.title}:** ${a.text}`;
  const out: string[] = [];
  const warning = officialLead(g, lang);
  if (warning) out.push(warning);
  const lead = out.length;
  const top = g.risk.top;
  const tomorrow = () => {
    const d = g.bundle.days[1];
    if (d) out.push(t("chat.tomorrow", { place: g.place, cond: t(`cond.${condition(d.code)}`).toLowerCase(), low: f.temp(d.tmin), high: f.temp(d.tmax), prob: `${f.num(d.precipProb ?? 0)}%`, mm: f.rain(d.precip), gust: f.wind(d.gustMax) }));
  };

  if (intent === "umbrella") out.push(...by("citizen", ["umbrella"]).map(line));
  else if (intent === "commute") out.push(...by("student", ["commute", "umbrella"]).map(line));
  else if (intent === "travel") out.push(...by("traveler", ["road", "visibility"]).map(line));
  else if (intent === "farm") {
    tomorrow();
    out.push(...by("farmer", ["irrigation", "spraying", "protect"]).map(line));
  } else if (intent === "heat") out.push(...by("citizen", ["heat"]).map(line));
  else if (intent === "clothing") out.push(...by("citizen", ["clothing"]).map(line));
  else if (intent === "outdoor") out.push(...by("citizen", ["outdoor"]).map(line));
  else if (intent === "tomorrow") tomorrow();
  else if (intent === "air") {
    const aqi = g.bundle.air?.usAqi;
    if (aqi != null) out.push(t("chat.air", { aqi: f.num(aqi) }));
    const h = g.risk.hazards.find((x) => x.id === "air");
    if (h?.available) out.push(explain(h, t, f), ...(h.score >= 25 ? precautions(h, t).map((p) => `- ${p}`) : []));
  } else if (intent === "day") out.push(daySummary(g.bundle, g.place, t, f));
  if (out.length === lead && intent !== "risk" && intent !== "prepare") out.push(daySummary(g.bundle, g.place, t, f));

  if (top.score >= 25) {
    if (!(intent === "air" && top.id === "air")) {
      out.push(`${t("chat.topRisk", { hazard: t(`hazard.${top.id}` as Key).toLowerCase(), level: t(`level.${top.level}`).toLowerCase() })} ${explain(top, t, f)}`);
      if (["risk", "prepare", "day"].includes(intent) || top.score >= 50) out.push([t("chat.prepare"), ...precautions(top, t).map((p) => `- ${p}`)].join("\n"));
    }
    out.push(t("chat.official"));
  } else if (["risk", "day", "prepare"].includes(intent)) out.push(t("chat.noRisk"));
  return out.join("\n\n");
}
