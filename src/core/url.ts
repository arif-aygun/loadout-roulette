import type { RollSettings } from "./roll";
import { newSeed, SEED_PATTERN } from "./rng";
import { DEFAULT_ROLE_FIT, DIFFICULTIES, ROLE_FITS, type Difficulty, type RoleFit } from "./schema";

export interface ParsedLink {
  settings: RollSettings;
  linkSeason: string | null;
  hadSeed: boolean;
}

export const MIN_TEAM = 1;
export const MAX_TEAM = 5;

function parseSize(raw: string | null): number {
  if (raw === null || !/^\d+$/.test(raw)) return MIN_TEAM;
  const n = Number(raw);
  return n >= MIN_TEAM && n <= MAX_TEAM ? n : MIN_TEAM;
}

/** Fits a reroll list to `size`: truncates, pads with 0, and maps non-integers to 0. */
export function normalizeRerolls(values: readonly number[], size: number): number[] {
  return Array.from({ length: size }, (_, i) => {
    const v = values[i];
    return v !== undefined && Number.isSafeInteger(v) && v >= 0 ? v : 0;
  });
}

function parseRerolls(raw: string | null, size: number): number[] {
  const parts = raw ? raw.split(".") : [];
  return normalizeRerolls(
    parts.map((p) => (/^\d+$/.test(p) ? Number(p) : 0)),
    size,
  );
}

export function parseSettings(search: string, gameIds: readonly string[]): ParsedLink {
  const q = new URLSearchParams(search);
  const rawSeed = q.get("seed");
  const hadSeed = rawSeed !== null && SEED_PATTERN.test(rawSeed);
  const size = parseSize(q.get("size"));
  const diff = q.get("diff");
  const game = q.get("game");
  const fit = q.get("fit");
  return {
    settings: {
      gameId: game !== null && gameIds.includes(game) ? game : (gameIds[0] ?? ""),
      seed: hadSeed ? (rawSeed as string) : newSeed(),
      size,
      synergy: size > 1 && q.get("synergy") === "1",
      difficulty: DIFFICULTIES.includes(diff as Difficulty) ? (diff as Difficulty) : "chill",
      roleFit: ROLE_FITS.includes(fit as RoleFit) ? (fit as RoleFit) : DEFAULT_ROLE_FIT,
      rerolls: parseRerolls(q.get("r"), size),
    },
    linkSeason: q.get("s"),
    hadSeed,
  };
}

export function serializeSettings(s: RollSettings, season: string): string {
  const parts: [string, string][] = [
    ["seed", s.seed],
    ["size", String(s.size)],
  ];
  if (s.synergy) parts.push(["synergy", "1"]);
  if (s.synergy && s.roleFit !== DEFAULT_ROLE_FIT) parts.push(["fit", s.roleFit]);
  parts.push(["diff", s.difficulty], ["game", s.gameId], ["s", season]);
  if (s.rerolls.some((r) => r > 0)) parts.push(["r", s.rerolls.join(".")]);
  return `?${new URLSearchParams(parts).toString()}`;
}
