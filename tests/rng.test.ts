import { describe, expect, test } from "vitest";
import { createRng, newSeed, SEED_PATTERN } from "../src/core/rng";

const take = (seed: string, n: number) => {
  const rng = createRng(seed);
  return Array.from({ length: n }, () => rng.next());
};

describe("createRng", () => {
  test("same seed gives same sequence", () => {
    expect(take("abc123", 20)).toEqual(take("abc123", 20));
  });

  test("different seeds diverge", () => {
    expect(take("abc123", 5)).not.toEqual(take("abc124", 5));
  });

  test("golden sequence", () => {
    const rng = createRng("8f3a2k");
    const values = Array.from({ length: 5 }, () => rng.int(1000));
    expect(values).toEqual(GOLDEN);
  });

  test("int stays in range", () => {
    const rng = createRng("range1");
    for (let i = 0; i < 10_000; i++) {
      const x = rng.int(7);
      expect(Number.isInteger(x)).toBe(true);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(7);
    }
  });

  test("shuffle does not mutate and is a permutation", () => {
    const input = [1, 2, 3, 4, 5, 6, 7, 8];
    const copy = [...input];
    const out = createRng("shuf01").shuffle(input);
    expect(input).toEqual(copy);
    expect([...out].sort((a, b) => a - b)).toEqual(copy);
  });

  test("sample returns n distinct", () => {
    const out = createRng("samp01").sample([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 3);
    expect(out).toHaveLength(3);
    expect(new Set(out).size).toBe(3);
  });

  test("sample throws when n > length", () => {
    expect(() => createRng("x").sample([1, 2], 3)).toThrow();
  });

  test("pick throws on empty", () => {
    expect(() => createRng("x").pick([])).toThrow();
  });
});

describe("newSeed", () => {
  test("matches SEED_PATTERN", () => {
    for (let i = 0; i < 100; i++) expect(newSeed()).toMatch(SEED_PATTERN);
  });
});

const GOLDEN: number[] = [869, 203, 23, 488, 354];
