import type { Lang, LocalizedText } from "../../core";
import { en } from "./en";
import { tr } from "./tr";

export type MessageKey = keyof typeof tr;
export const LANG_STORAGE_KEY = "lr-lang";
export const LANGS: readonly Lang[] = ["tr", "en"];

const MESSAGES: Record<Lang, Record<MessageKey, string>> = { tr, en };

export function t(lang: Lang, key: MessageKey, vars: Record<string, string | number> = {}): string {
  return MESSAGES[lang][key].replace(/\{(\w+)\}/g, (m, name: string) =>
    name in vars ? String(vars[name]) : m,
  );
}

export function loc(lang: Lang, text: LocalizedText): string {
  return text[lang];
}

function isLang(v: unknown): v is Lang {
  return LANGS.includes(v as Lang);
}

export function detectLang(storage: Pick<Storage, "getItem"> | null, navigatorLang: string | undefined): Lang {
  try {
    const saved = storage?.getItem(LANG_STORAGE_KEY);
    if (isLang(saved)) return saved;
  } catch {
    // Storage blocked (private mode etc.): fall back to the browser language.
  }
  return navigatorLang?.toLowerCase().startsWith("tr") ? "tr" : "en";
}

export function saveLang(storage: Pick<Storage, "setItem"> | null, lang: Lang): void {
  try {
    storage?.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Storage blocked: the choice simply isn't remembered.
  }
}
