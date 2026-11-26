import { assignRoles } from "./roles";
import { createRng, type Rng } from "./rng";
import { ROLE_FIT_CHANCE, type Difficulty, type Game, type GameClass, type Item, type RoleFit } from "./schema";

export interface RollSettings {
  gameId: string;
  seed: string;
  size: number;
  synergy: boolean;
  difficulty: Difficulty;
  roleFit: RoleFit;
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

interface SlotRoleRule {
  role: string | null;
  /** Probability of drawing the slot's first item from the role pool. */
  chance: number;
  /** This slot carries the "at least one role item" guarantee. */
  forced: boolean;
}

function pickSlotItems(all: readonly Item[], count: number, rule: SlotRoleRule, rng: Rng): string[] {
  const rolePool = rule.role === null ? [] : all.filter(hasRole(rule.role));
  if (rolePool.length === 0) return rng.sample(all, count).map((i) => i.id);
  // Always draw, so the stream position never depends on the fit level.
  const useRole = rng.next() < rule.chance || rule.forced;
  if (!useRole) return rng.sample(all, count).map((i) => i.id);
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

/** Picks the slot that guarantees a role item, at random among slots that have one. */
function pickAnchorSlot(game: Game, cls: GameClass, role: string | null, rng: Rng): string | null {
  if (role === null) return null;
  const candidates = game.slots.filter((s) => (cls.items[s.id] ?? []).some(hasRole(role)));
  return candidates.length > 0 ? rng.pick(candidates).id : null;
}

export interface PlayerRollOptions {
  role: string | null;
  difficulty: Difficulty;
  roleFit: RoleFit;
  index: number;
}

export function rollPlayer(game: Game, opts: PlayerRollOptions, rng: Rng): PlayerLoadout {
  const { role, difficulty, roleFit, index } = opts;
  const cls = pickClass(game, role, rng);
  const anchor = pickAnchorSlot(game, cls, role, rng);
  const chance = ROLE_FIT_CHANCE[roleFit];
  const slots: Record<string, string[]> = {};
  for (const slot of game.slots) {
    const rule: SlotRoleRule = { role, chance, forced: slot.id === anchor };
    slots[slot.id] = pickSlotItems(cls.items[slot.id] ?? [], slot.count, rule, rng);
  }
  return { index, role, classId: cls.id, slots, challenges: pickChallenges(game, difficulty, rng) };
}

export function rollTeam(game: Game, s: RollSettings): PlayerLoadout[] {
  const roles: (string | null)[] =
    s.synergy && s.size > 1
      ? assignRoles(game, s.size, createRng(`${s.seed}:team`))
      : Array.from({ length: s.size }, () => null);
  return roles.map((role, index) =>
    rollPlayer(
      game,
      { role, difficulty: s.difficulty, roleFit: s.roleFit, index },
      createRng(`${s.seed}:p${index}:${s.rerolls[index] ?? 0}`),
    ),
  );
}
