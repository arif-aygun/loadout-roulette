import { expect, test } from "vitest";
import { loadGames } from "../src/ui/games";
import fixture from "./fixtures/test-game.json";

test("games are ordered by id, independent of locale", () => {
  const mk = (id: string, name: string) => ({ default: { ...structuredClone(fixture), id, name } });
  const games = loadGames({ a: mk("zeta", "Ångström"), b: mk("alpha", "Zulu"), c: mk("mid", "İstanbul") });
  expect(games.map((g) => g.id)).toEqual(["alpha", "mid", "zeta"]);
});
