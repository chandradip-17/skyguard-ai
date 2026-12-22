import { bn } from "./bn";
import { en, type Dict, type Key } from "./en";
import { es } from "./es";
import { fr } from "./fr";
import { hi } from "./hi";

export type Lang = "en" | "hi" | "bn" | "es" | "fr";
export const LANGS: { id: Lang; label: string; locale: string; english: string }[] = [
  { id: "en", label: "English", locale: "en-GB", english: "English" },
  { id: "hi", label: "हिन्दी", locale: "hi-IN", english: "Hindi" },
  { id: "bn", label: "বাংলা", locale: "bn-IN", english: "Bengali" },
  { id: "es", label: "Español", locale: "es-ES", english: "Spanish" },
  { id: "fr", label: "Français", locale: "fr-FR", english: "French" },
];
export const DICTS: Record<Lang, Dict> = { en, hi, bn, es, fr };
export const localeOf = (l: Lang) => LANGS.find((x) => x.id === l)!.locale;

export type Vars = Record<string, string | number>;
export type T = (key: Key, vars?: Vars) => string;

export const translator = (lang: Lang): T => (key, vars) =>
  DICTS[lang][key].replace(/\{(\w+)\}/g, (_, k: string) => String(vars?.[k] ?? `{${k}}`))
    // "7:00 a. m." at the end of a sentence must not leave two full stops.
    .replace(/\.\.(?=\s|$)/g, ".");

export type { Key };
