import { describe, expect, test } from "vitest";
import { parseGame } from "../src/core/schema";
import fixture from "./fixtures/test-game.json";

type Raw = typeof fixture & Record<string, unknown>;
const clone = (): Raw => structuredClone(fixture) as Raw;

describe("parseGame", () => {
  test("fixture parses", () => {
    expect(parseGame(fixture).id).toBe("test-game");
  });

  test("roles/modes default to [] and compositions to {}", () => {
    const raw = clone() as Record<string, unknown>;
    delete raw.compositions;
    const game = parseGame(raw);
    const dash = game.classes[0]?.items.spec?.find((i) => i.id === "l-dash");
    expect(dash?.roles).toEqual([]);
    expect(dash?.modes).toEqual([]);
    expect(game.compositions).toEqual({});
  });

  const broken: Array<[string, (g: Raw) => void]> = [
    ["unknown item role", (g) => { g.classes[0]!.items.weapon[0]!.roles = ["tank"]; }],
    ["unknown composition role", (g) => { g.compositions["3"] = [["support", "frontline", "tank"]]; }],
    ["composition length mismatch", (g) => { g.compositions["3"] = [["support", "frontline"]]; }],
    ["too few items for slot count", (g) => { g.classes[0]!.items.gadget = g.classes[0]!.items.gadget.slice(0, 2); }],
    ["unknown slot key in items", (g) => { (g.classes[0]!.items as Record<string, unknown>).extra = []; }],
    ["missing slot in items", (g) => { delete (g.classes[0]!.items as Record<string, unknown>).spec; }],
    ["missing en translation", (g) => { (g.challenges[0]!.text as Record<string, string>) = { tr: "x" }; }],
    ["no cursed challenge", (g) => { g.challenges = g.challenges.filter((c) => c.tier !== "cursed"); }],
    ["no spicy challenge", (g) => { g.challenges = g.challenges.filter((c) => c.tier !== "spicy"); }],
    ["duplicate item id in slot", (g) => {
      const gadgets = g.classes[0]!.items.gadget;
      gadgets[1] = { ...gadgets[1]!, id: gadgets[0]!.id };
    }],
  ];

  test.each(broken)("rejects: %s", (_name, mutate) => {
    const raw = clone();
    mutate(raw);
    expect(() => parseGame(raw)).toThrow();
  });

  test("error message names the path", () => {
    const raw = clone();
    raw.classes[2]!.items.gadget = raw.classes[2]!.items.gadget.slice(0, 2);
    expect(() => parseGame(raw)).toThrow(/heavy.*gadget/);
  });
});

describe("item image", () => {
  const withImage = (image: unknown) => {
    const raw = clone();
    (raw.classes[0]!.items.weapon[0] as Record<string, unknown>).image = image;
    return raw;
  };

  test("accepts an https image url", () => {
    const game = parseGame(withImage("https://example.com/a.webp"));
    expect(game.classes[0]!.items.weapon![0]!.image).toBe("https://example.com/a.webp");
  });

  test.each(["javascript:alert(1)", "http://example.com/a.png", "not a url", 42])("rejects image %s", (image) => {
    expect(() => parseGame(withImage(image))).toThrow();
  });

  test("image is optional", () => {
    expect(parseGame(fixture).classes[0]!.items.weapon![0]!.image).toBeUndefined();
  });
});

describe("displayOrder", () => {
  test("accepts a permutation of slot ids", () => {
    const raw = { ...clone(), displayOrder: ["spec", "weapon", "gadget"] };
    expect(parseGame(raw).displayOrder).toEqual(["spec", "weapon", "gadget"]);
  });

  test.each([
    [["spec", "weapon"]],
    [["spec", "weapon", "weapon"]],
    [["spec", "weapon", "nope"]],
  ])("rejects %j", (order) => {
    expect(() => parseGame({ ...clone(), displayOrder: order })).toThrow();
  });
});

describe("slot icon", () => {
  const withIcon = (icon: unknown) => {
    const raw = clone();
    (raw.slots[0] as Record<string, unknown>).icon = icon;
    return raw;
  };

  test.each(["weapon", "specialization", "gadget"])("accepts built-in icon %s", (icon) => {
    expect(parseGame(withIcon(icon)).slots[0]!.icon).toBe(icon);
  });

  test("rejects unknown icon", () => {
    expect(() => parseGame(withIcon("<svg>"))).toThrow();
  });
});

describe("item icon", () => {
  const withItemIcon = (icon: unknown) => {
    const raw = clone();
    (raw.classes[0]!.items.gadget[0] as Record<string, unknown>).icon = icon;
    return raw;
  };

  test.each(["offensive", "defensive", "utility"])("accepts category icon %s", (icon) => {
    expect(parseGame(withItemIcon(icon)).classes[0]!.items.gadget![0]!.icon).toBe(icon);
  });

  test("rejects unknown item icon", () => {
    expect(() => parseGame(withItemIcon("bomb"))).toThrow();
  });
});
