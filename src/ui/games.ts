import { parseGame, type Game } from "../core";

/**
 * Parses bundled game modules and orders them by id with a plain code-point
 * comparison, so the default game (index 0) is the same in every browser locale.
 */
export function loadGames(modules: Record<string, { default: unknown }>): Game[] {
  return Object.values(modules)
    .map((m) => parseGame(m.default))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}
