import { assignRoles } from "./roles";
import { createRng, type Rng } from "./rng";
import type { Difficulty, Game, GameClass, Item } from "./schema";

export interface RollSettings {
  gameId: string;
  seed: string;
  size: number;
  synergy: boolean;
  difficulty: Difficulty;
  rerolls: number[];
}

export interface PlayerLoadout {
  index: number;
  role: string | null;
  classId: string;
  slots: Record<string, string[]>;
  challenges: string[];
}

const hasRole = (role: string) => (item: Item): boolean => item.roles.includes(role);

function pickClass(game: Game, role: string | null, rng: Rng): GameClass {
  if (role === null) return rng.pick(game.classes);
  const fitting = game.classes.filter((c) => Object.values(c.items).some((items) => items.some(hasRole(role))));
  return rng.pick(fitting.length > 0 ? fitting : game.classes);
}

function pickSlotItems(all: readonly Item[], count: number, role: string | null, rng: Rng): string[] {
  const rolePool = role === null ? [] : all.filter(hasRole(role));
  if (rolePool.length === 0) return rng.sample(all, count).map((i) => i.id);
  const first = rng.pick(rolePool);
  const rest = rng.sample(
    all.filter((i) => i.id !== first.id),
    count - 1,
  );
  return [first, ...rest].map((i) => i.id);
}

function pickChallenges(game: Game, difficulty: Difficulty, rng: Rng): string[] {
  if (difficulty === "chill") return [];
  if (difficulty === "spicy") return [rng.pick(game.challenges.filter((c) => c.tier === "spicy")).id];
  const cursed = rng.pick(game.challenges.filter((c) => c.tier === "cursed"));
  const other = rng.pick(game.challenges.filter((c) => c.id !== cursed.id));
  return [cursed.id, other.id];
}

export function rollPlayer(
  game: Game,
  role: string | null,
  difficulty: Difficulty,
  rng: Rng,
  index: number,
): PlayerLoadout {
  const cls = pickClass(game, role, rng);
  const slots: Record<string, string[]> = {};
  for (const slot of game.slots) {
    slots[slot.id] = pickSlotItems(cls.items[slot.id] ?? [], slot.count, role, rng);
  }
  return { index, role, classId: cls.id, slots, challenges: pickChallenges(game, difficulty, rng) };
}

export function rollTeam(game: Game, s: RollSettings): PlayerLoadout[] {
  const roles: (string | null)[] =
    s.synergy && s.size > 1
      ? assignRoles(game, s.size, createRng(`${s.seed}:team`))
      : Array.from({ length: s.size }, () => null);
  return roles.map((role, i) =>
    rollPlayer(game, role, s.difficulty, createRng(`${s.seed}:p${i}:${s.rerolls[i] ?? 0}`), i),
  );
}
