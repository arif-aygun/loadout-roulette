import { describe, expect, test } from "vitest";
import { detectLang, LANG_STORAGE_KEY, loc, saveLang, t } from "../src/ui/i18n";
import { en } from "../src/ui/i18n/en";
import { tr } from "../src/ui/i18n/tr";

const store = (value: string | null) => ({ getItem: (k: string) => (k === LANG_STORAGE_KEY ? value : null) });
const throwing = {
  getItem: () => { throw new Error("blocked"); },
  setItem: () => { throw new Error("blocked"); },
};

describe("i18n", () => {
  test("t replaces vars", () => {
    expect(t("en", "player", { n: 2 })).toBe("Player 2");
    expect(t("tr", "player", { n: 2 })).toBe("Oyuncu 2");
  });

  test("loc picks language", () => {
    expect(loc("tr", { tr: "a", en: "b" })).toBe("a");
    expect(loc("en", { tr: "a", en: "b" })).toBe("b");
  });

  test.each([
    ["en", "tr-TR", "en"],
    [null, "tr-TR", "tr"],
    [null, "de", "en"],
    [null, undefined, "en"],
    ["xx", "tr", "tr"],
  ] as const)("detectLang(stored=%s, nav=%s) = %s", (stored, nav, expected) => {
    expect(detectLang(store(stored), nav)).toBe(expected);
  });

  test("detectLang survives throwing storage", () => {
    expect(detectLang(throwing, "tr-TR")).toBe("tr");
    expect(detectLang(null, "tr")).toBe("tr");
  });

  test("saveLang survives throwing storage", () => {
    expect(() => saveLang(throwing, "en")).not.toThrow();
    expect(() => saveLang(null, "en")).not.toThrow();
  });

  test("en has every tr key with non-empty string", () => {
    for (const key of Object.keys(tr)) {
      expect((en as Record<string, string>)[key]?.length ?? 0).toBeGreaterThan(0);
    }
  });
});
