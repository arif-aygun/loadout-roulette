import { describe, expect, test } from "vitest";
import type { RollSettings } from "../src/core/roll";
import { SEED_PATTERN } from "../src/core/rng";
import { parseSettings, serializeSettings } from "../src/core/url";

const IDS = ["test-game", "other-game"];

describe("url settings", () => {
  test("round trip", () => {
    const s: RollSettings = {
      gameId: "other-game", seed: "8f3a2k", size: 4, synergy: true, difficulty: "cursed", roleFit: "strict", rerolls: [0, 3, 0, 1],
    };
    const parsed = parseSettings(serializeSettings(s, "T1"), IDS);
    expect(parsed.settings).toEqual(s);
    expect(parsed.linkSeason).toBe("T1");
    expect(parsed.hadSeed).toBe(true);
  });

  test("spec example", () => {
    const p = parseSettings("?seed=8f3a2k&size=3&synergy=1&diff=spicy&game=test-game&s=S9&r=0.2.0", IDS);
    expect(p.settings).toEqual({
      gameId: "test-game", seed: "8f3a2k", size: 3, synergy: true, difficulty: "spicy", roleFit: "balanced", rerolls: [0, 2, 0],
    });
    expect(p.linkSeason).toBe("S9");
  });

  test("defaults on garbage", () => {
    const p = parseSettings("?size=9&diff=hard&seed=XYZ!&game=nope", IDS);
    expect(p.settings.size).toBe(1);
    expect(p.settings.difficulty).toBe("chill");
    expect(p.settings.gameId).toBe("test-game");
    expect(p.settings.seed).toMatch(SEED_PATTERN);
    expect(p.settings.rerolls).toEqual([0]);
    expect(p.hadSeed).toBe(false);
    expect(p.linkSeason).toBeNull();
  });

  test("empty search uses defaults", () => {
    const p = parseSettings("", IDS);
    expect(p.settings.size).toBe(1);
    expect(p.hadSeed).toBe(false);
  });

  test.each([
    ["5", [5, 0, 0]],
    ["1.2.3.4.5", [1, 2, 3]],
    ["-1.x.2", [0, 0, 2]],
    ["1e3.0.0", [0, 0, 0]],
    ["", [0, 0, 0]],
  ])("r=%s normalizes to %j for size 3", (r, expected) => {
    expect(parseSettings(`?seed=abc123&size=3&r=${r}`, IDS).settings.rerolls).toEqual(expected);
  });

  test("size 1 ignores synergy", () => {
    expect(parseSettings("?seed=abc123&size=1&synergy=1", IDS).settings.synergy).toBe(false);
  });

  test("omits r when all zero and synergy when false", () => {
    const q = serializeSettings(
      { gameId: "test-game", seed: "abc123", size: 2, synergy: false, difficulty: "chill", roleFit: "balanced", rerolls: [0, 0] },
      "T1",
    );
    expect(q).toBe("?seed=abc123&size=2&diff=chill&game=test-game&s=T1");
  });
});

describe("role fit in url", () => {
  test.each([
    ["?seed=abc123&size=3&synergy=1&fit=strict", "strict"],
    ["?seed=abc123&size=3&synergy=1&fit=loose", "loose"],
    ["?seed=abc123&size=3&synergy=1&fit=wild", "balanced"],
    ["?seed=abc123&size=3&synergy=1", "balanced"],
  ])("%s → %s", (search, expected) => {
    expect(parseSettings(search, IDS).settings.roleFit).toBe(expected);
  });

  test("fit written only when synergy is on and not balanced", () => {
    const base = { gameId: "test-game", seed: "abc123", size: 3, difficulty: "chill", rerolls: [0, 0, 0] } as const;
    expect(serializeSettings({ ...base, rerolls: [0, 0, 0], synergy: true, roleFit: "loose" }, "T1")).toContain("fit=loose");
    expect(serializeSettings({ ...base, rerolls: [0, 0, 0], synergy: true, roleFit: "balanced" }, "T1")).not.toContain("fit=");
    expect(serializeSettings({ ...base, rerolls: [0, 0, 0], synergy: false, roleFit: "loose" }, "T1")).not.toContain("fit=");
  });
});
