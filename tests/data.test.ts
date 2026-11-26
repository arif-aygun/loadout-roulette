import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { parseGame, rollTeam } from "../src/core";

const DIR = join(import.meta.dirname, "..", "data", "games");
const files = readdirSync(DIR).filter((f) => f.endsWith(".json"));

describe.each(files)("data/games/%s", (file) => {
  const game = parseGame(JSON.parse(readFileSync(join(DIR, file), "utf8")));

  test("id matches file name", () => {
    expect(`${game.id}.json`).toBe(file);
  });

  test("rolls size 5 cursed synergy without throwing", () => {
    for (let i = 0; i < 20; i++) {
      const team = rollTeam(game, {
        gameId: game.id, seed: `d${String(i).padStart(5, "0")}`, size: 5, synergy: true,
        difficulty: "cursed", roleFit: "loose", rerolls: [0, 0, 0, 0, 0],
      });
      expect(team).toHaveLength(5);
    }
  });
});
