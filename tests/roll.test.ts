import { describe, expect, test } from "vitest";
import { rollTeam, type RollSettings } from "../src/core/roll";
import { parseGame } from "../src/core/schema";
import fixture from "./fixtures/test-game.json";

const game = parseGame(fixture);
const SEEDS = Array.from({ length: 50 }, (_, i) => `s${String(i).padStart(5, "0")}`);

const settings = (over: Partial<RollSettings> = {}): RollSettings => ({
  gameId: "test-game",
  seed: "abc123",
  size: 3,
  synergy: false,
  difficulty: "chill",
  roleFit: "balanced",
  rerolls: [0, 0, 0],
  ...over,
});

const findClass = (id: string) => game.classes.find((c) => c.id === id)!;

describe("rollTeam", () => {
  test("same settings give deep-equal team", () => {
    expect(rollTeam(game, settings())).toEqual(rollTeam(game, settings()));
  });

  test("slot items belong to chosen class, lengths match count, no duplicates", () => {
    for (const seed of SEEDS) {
      for (const p of rollTeam(game, settings({ seed, size: 5, rerolls: [0, 0, 0, 0, 0] }))) {
        const cls = findClass(p.classId);
        for (const slot of game.slots) {
          const ids = p.slots[slot.id]!;
          expect(ids).toHaveLength(slot.count);
          expect(new Set(ids).size).toBe(ids.length);
          const valid = cls.items[slot.id]!.map((i) => i.id);
          for (const itemId of ids) expect(valid).toContain(itemId);
        }
      }
    }
  });

  test("synergy roles follow composition and each player gets an item with their role", () => {
    for (const seed of SEEDS) {
      const team = rollTeam(game, settings({ seed, synergy: true }));
      expect(team.map((p) => p.role).sort()).toEqual(["flanker", "frontline", "support"]);
      for (const p of team) {
        const cls = findClass(p.classId);
        const hasRoleItem = game.slots.some((slot) =>
          p.slots[slot.id]!.some((id) => cls.items[slot.id]!.find((i) => i.id === id)!.roles.includes(p.role!)),
        );
        expect(hasRoleItem).toBe(true);
      }
    }
  });

  test("sniper role always gets light class", () => {
    let seen = 0;
    for (const seed of SEEDS) {
      for (const p of rollTeam(game, settings({ seed, size: 5, synergy: true, rerolls: [0, 0, 0, 0, 0] }))) {
        if (p.role === "sniper") {
          seen++;
          expect(p.classId).toBe("light");
        }
      }
    }
    expect(seen).toBeGreaterThan(0);
  });

  test("synergy off gives null roles", () => {
    expect(rollTeam(game, settings()).every((p) => p.role === null)).toBe(true);
  });

  test("size 1 with synergy gives null role", () => {
    const team = rollTeam(game, settings({ size: 1, synergy: true, rerolls: [0] }));
    expect(team).toHaveLength(1);
    expect(team[0]!.role).toBeNull();
  });

  test("difficulty controls challenge count and tier", () => {
    const tierOf = (id: string) => game.challenges.find((c) => c.id === id)!.tier;
    for (const seed of SEEDS) {
      for (const p of rollTeam(game, settings({ seed, difficulty: "chill" }))) expect(p.challenges).toEqual([]);
      for (const p of rollTeam(game, settings({ seed, difficulty: "spicy" }))) {
        expect(p.challenges).toHaveLength(1);
        expect(tierOf(p.challenges[0]!)).toBe("spicy");
      }
      for (const p of rollTeam(game, settings({ seed, difficulty: "cursed" }))) {
        expect(p.challenges).toHaveLength(2);
        expect(new Set(p.challenges).size).toBe(2);
        expect(p.challenges.some((id) => tierOf(id) === "cursed")).toBe(true);
      }
    }
  });

  test("reroll changes only that player and keeps their role", () => {
    let changed = 0;
    for (const seed of SEEDS.slice(0, 10)) {
      const before = rollTeam(game, settings({ seed, synergy: true, difficulty: "cursed" }));
      const after = rollTeam(game, settings({ seed, synergy: true, difficulty: "cursed", rerolls: [0, 1, 0] }));
      expect(after[0]).toEqual(before[0]);
      expect(after[2]).toEqual(before[2]);
      expect(after[1]!.role).toBe(before[1]!.role);
      if (JSON.stringify(after[1]) !== JSON.stringify(before[1])) changed++;
    }
    expect(changed).toBeGreaterThan(0);
  });

  test("does not mutate game", () => {
    const snapshot = structuredClone(game);
    rollTeam(game, settings({ synergy: true, difficulty: "cursed" }));
    expect(game).toEqual(snapshot);
  });
});

describe("role fit", () => {
  const roleOf = (classId: string, slotId: string, itemId: string) =>
    findClass(classId).items[slotId]!.find((i) => i.id === itemId)!.roles;
  const SEEDS_300 = Array.from({ length: 300 }, (_, i) => `f${String(i).padStart(5, "0")}`);

  /** Share of synergy players whose weapon carries their role, among classes that have such a weapon. */
  function weaponFitRate(roleFit: RollSettings["roleFit"]): number {
    let fit = 0;
    let total = 0;
    for (const seed of SEEDS_300) {
      for (const p of rollTeam(game, settings({ seed, synergy: true, roleFit }))) {
        const pool = findClass(p.classId).items.weapon!.filter((i) => i.roles.includes(p.role!));
        if (pool.length === 0) continue;
        total++;
        if (roleOf(p.classId, "weapon", p.slots.weapon![0]!).includes(p.role!)) fit++;
      }
    }
    return fit / total;
  }

  test("strict always picks role items when the class has them", () => {
    expect(weaponFitRate("strict")).toBe(1);
  });

  test("looser settings mix in off-role weapons", () => {
    const balanced = weaponFitRate("balanced");
    const loose = weaponFitRate("loose");
    expect(balanced).toBeLessThan(1);
    expect(loose).toBeLessThan(balanced);
  });

  test("every fit level guarantees at least one role item", () => {
    for (const roleFit of ["strict", "balanced", "loose"] as const) {
      for (const seed of SEEDS_300) {
        for (const p of rollTeam(game, settings({ seed, synergy: true, roleFit }))) {
          const any = game.slots.some((s) => p.slots[s.id]!.some((id) => roleOf(p.classId, s.id, id).includes(p.role!)));
          expect(any).toBe(true);
        }
      }
    }
  });
});
