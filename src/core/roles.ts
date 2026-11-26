import type { Rng } from "./rng";
import type { Game } from "./schema";

/**
 * Assigns one role per player for synergy mode.
 * Uses a composition template for the team size when the game defines one,
 * otherwise cycles through a shuffled role list so no role appears more than
 * once more often than any other.
 */
export function assignRoles(game: Game, size: number, rng: Rng): string[] {
  const templates = game.compositions[String(size)];
  if (templates && templates.length > 0) {
    return rng.shuffle(rng.pick(templates));
  }
  const shuffled = rng.shuffle(game.roles.map((r) => r.id));
  return Array.from({ length: size }, (_, i) => shuffled[i % shuffled.length] as string);
}
