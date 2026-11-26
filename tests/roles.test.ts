import { describe, expect, test } from "vitest";
import { assignRoles } from "../src/core/roles";
import { createRng } from "../src/core/rng";
import { parseGame } from "../src/core/schema";
import fixture from "./fixtures/test-game.json";

const game = parseGame(fixture);

describe("assignRoles", () => {
  test("uses composition when present", () => {
    const roles = assignRoles(game, 3, createRng("roles1"));
    expect([...roles].sort()).toEqual(["flanker", "frontline", "support"]);
  });

  test("balanced fallback for size 5", () => {
    for (const seed of ["a", "b", "c", "d", "e"]) {
      const roles = assignRoles(game, 5, createRng(seed));
      expect(roles).toHaveLength(5);
      const counts = game.roles.map((r) => roles.filter((x) => x === r.id).length);
      expect(Math.min(...counts)).toBeGreaterThanOrEqual(1);
      expect(Math.max(...counts)).toBeLessThanOrEqual(2);
    }
  });

  test("size 2 without composition gives two different roles", () => {
    const roles = assignRoles(game, 2, createRng("two"));
    expect(new Set(roles).size).toBe(2);
  });

  test("deterministic", () => {
    expect(assignRoles(game, 4, createRng("det"))).toEqual(assignRoles(game, 4, createRng("det")));
  });
});
