// @vitest-environment jsdom
import { beforeEach, describe, expect, test } from "vitest";
import { parseGame } from "../src/core";
import { startApp } from "../src/ui/app";
import fixture from "./fixtures/test-game.json";

const game = parseGame(fixture);

function mount(search: string, games = [game]): HTMLElement {
  window.history.replaceState(null, "", `/${search}`);
  document.body.innerHTML = '<div id="app"></div>';
  const root = document.getElementById("app")!;
  startApp(root, games, window);
  return root;
}

const cards = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>("[data-player]")];
const cardItems = (card: HTMLElement) => [...card.querySelectorAll("[data-item]")].map((e) => e.getAttribute("data-item"));
const params = () => new URLSearchParams(window.location.search);

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("lr-lang", "tr");
});

describe("ui", () => {
  test("renders one card per player and writes seed to url", () => {
    const root = mount("?size=3");
    expect(cards(root)).toHaveLength(3);
    expect(params().get("seed")).toMatch(/^[0-9a-z]{6}$/);
  });

  test("same link renders same loadout", () => {
    const a = cards(mount("?seed=abc123&size=2")).map(cardItems);
    const b = cards(mount("?seed=abc123&size=2")).map(cardItems);
    expect(a).toEqual(b);
  });

  test("escapes data", () => {
    const evil = structuredClone(fixture);
    evil.classes.forEach((c) => c.items.weapon.forEach((w) => { w.name = '<img src=x onerror="alert(1)">'; }));
    const root = mount("?seed=abc123", [parseGame(evil)]);
    expect(root.querySelector("img")).toBeNull();
    expect(root.textContent).toContain("<img");
  });

  test("reroll button updates only that card and url r param", () => {
    const root = mount("?seed=abc123&size=3&diff=cursed");
    const before = cards(root).map(cardItems);
    let after = before;
    for (let i = 0; i < 5 && JSON.stringify(after[1]) === JSON.stringify(before[1]); i++) {
      cards(root)[1]!.querySelector<HTMLButtonElement>("[data-action=reroll]")!.click();
      after = cards(root).map(cardItems);
    }
    expect(after[0]).toEqual(before[0]);
    expect(after[2]).toEqual(before[2]);
    expect(after[1]).not.toEqual(before[1]);
    expect(params().get("r")).toMatch(/^0\.\d+\.0$/);
  });

  test("roll button changes seed and clears rerolls", () => {
    const root = mount("?seed=abc123&size=2&r=3.1");
    root.querySelector<HTMLButtonElement>("[data-action=roll]")!.click();
    expect(params().get("seed")).not.toBe("abc123");
    expect(params().get("r")).toBeNull();
  });

  test("season mismatch shows banner", () => {
    expect(mount("?seed=abc123&s=OLD").querySelector("[data-season-warning]")).not.toBeNull();
    expect(mount("?seed=abc123&s=T1").querySelector("[data-season-warning]")).toBeNull();
  });

  test("copy falls back when clipboard missing", async () => {
    Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true });
    const root = mount("?seed=abc123");
    root.querySelector<HTMLButtonElement>("[data-action=copy]")!.click();
    await new Promise((r) => setTimeout(r, 0));
    const input = root.querySelector<HTMLInputElement>("[data-copy-fallback]");
    expect(input).not.toBeNull();
    expect(input!.value).toContain("seed=abc123");
  });

  test("language toggle switches text without changing result", () => {
    const root = mount("?seed=abc123&size=2");
    const before = cards(root).map(cardItems);
    expect(root.textContent).toContain("Oyuncu 1");
    root.querySelector<HTMLButtonElement>("[data-lang=en]")!.click();
    expect(root.textContent).toContain("Player 1");
    expect(cards(root).map(cardItems)).toEqual(before);
    expect(localStorage.getItem("lr-lang")).toBe("en");
  });

  test("synergy checkbox is disabled for size 1", () => {
    const root = mount("?seed=abc123&size=1");
    expect(root.querySelector<HTMLInputElement>("[data-control=synergy]")!.disabled).toBe(true);
  });

  test("changing team size keeps seed", () => {
    const root = mount("?seed=abc123&size=2");
    root.querySelector<HTMLButtonElement>("[data-size='4']")!.click();
    expect(cards(root)).toHaveLength(4);
    expect(root.querySelector("[data-size='4']")!.getAttribute("aria-pressed")).toBe("true");
    expect(params().get("seed")).toBe("abc123");
  });
});

describe("ui history", () => {
  test("back button restores season warning", async () => {
    const root = mount("?seed=abc123&s=OLD");
    root.querySelector<HTMLButtonElement>("[data-action=roll]")!.click();
    expect(root.querySelector("[data-season-warning]")).toBeNull();
    const popped = new Promise((r) => window.addEventListener("popstate", r, { once: true }));
    window.history.back();
    await popped;
    expect(params().get("seed")).toBe("abc123");
    expect(root.querySelector("[data-season-warning]")).not.toBeNull();
  });
});

describe("ui role fit", () => {
  test("role fit buttons appear only with synergy and update url", () => {
    expect(mount("?seed=abc123&size=3").querySelector("[data-fit]")).toBeNull();
    const root = mount("?seed=abc123&size=3&synergy=1");
    root.querySelector<HTMLButtonElement>("[data-fit=loose]")!.click();
    expect(params().get("fit")).toBe("loose");
    expect(root.querySelector("[data-fit=loose]")!.getAttribute("aria-pressed")).toBe("true");
  });
});

describe("ui loadout tiles", () => {
  const iconGame = () => {
    const g = structuredClone(fixture) as typeof fixture;
    g.classes.forEach((c) =>
      Object.values(c.items).forEach((items) =>
        items.forEach((i) => { (i as Record<string, unknown>).image = `https://example.com/${i.id}.webp`; }),
      ),
    );
    return parseGame(g);
  };

  test("each loadout item renders an icon tile with name and alt text", () => {
    const root = mount("?seed=abc123", [iconGame()]);
    const tiles = [...cards(root)[0]!.querySelectorAll<HTMLElement>("[data-item]")];
    expect(tiles).toHaveLength(5);
    for (const tile of tiles) {
      const img = tile.querySelector("img")!;
      expect(img.getAttribute("src")).toBe(`https://example.com/${tile.dataset.item}.webp`);
      expect(img.getAttribute("referrerpolicy")).toBe("no-referrer");
      expect(img.getAttribute("alt")).toBe("");
      expect(tile.textContent!.trim().length).toBeGreaterThan(0);
    }
  });

  test("tiles follow displayOrder and sit under labelled slot groups", () => {
    const g = iconGame();
    const root = mount("?seed=abc123", [{ ...g, displayOrder: ["spec", "weapon", "gadget"] }]);
    const card = cards(root)[0]!;
    const slots = [...card.querySelectorAll<HTMLElement>("[data-item]")].map((t) => t.dataset.slot);
    expect(slots).toEqual(["spec", "weapon", "gadget", "gadget", "gadget"]);
    const labels = [...card.querySelectorAll("[data-group] .group-label")].map((l) => l.textContent);
    expect(labels).toEqual(["Uzmanlık", "Silah", "Gadget"]);
  });

  test("without displayOrder tiles follow slot definition order", () => {
    const root = mount("?seed=abc123", [iconGame()]);
    const first = cards(root)[0]!.querySelector<HTMLElement>("[data-item]")!;
    expect(first.dataset.slot).toBe("weapon");
  });

  test("broken icon falls back to a text tile", () => {
    const root = mount("?seed=abc123", [iconGame()]);
    const img = root.querySelector<HTMLImageElement>("[data-item] img")!;
    img.dispatchEvent(new Event("error"));
    expect(img.closest("[data-item]")!.classList.contains("no-img")).toBe(true);
  });

  test("items without image render without img element", () => {
    const root = mount("?seed=abc123");
    expect(root.querySelector("[data-item] img")).toBeNull();
  });
});

describe("ui polish", () => {
  test("reroll keeps keyboard focus on the same reroll button", () => {
    const root = mount("?seed=abc123&size=3");
    const btn = cards(root)[1]!.querySelector<HTMLButtonElement>("[data-action=reroll]")!;
    btn.focus();
    btn.click();
    const active = document.activeElement as HTMLElement;
    expect(active.dataset.action).toBe("reroll");
    expect(active.dataset.index).toBe("1");
  });

  test("reroll reveals only that card; roll reveals all", () => {
    const root = mount("?seed=abc123&size=3");
    cards(root)[1]!.querySelector<HTMLButtonElement>("[data-action=reroll]")!.click();
    expect(cards(root).map((c) => c.classList.contains("reveal"))).toEqual([false, true, false]);
    root.querySelector<HTMLButtonElement>("[data-action=roll]")!.click();
    expect(cards(root).every((c) => c.classList.contains("reveal"))).toBe(true);
  });

  test("footer carries the non-affiliation notice", () => {
    expect(mount("?seed=abc123").querySelector("footer")!.textContent).toContain("Embark");
  });
});

describe("ui slot badges", () => {
  test("tiles show the slot's icon badge when the slot defines one", () => {
    const g = structuredClone(fixture) as typeof fixture;
    (g.slots[0] as Record<string, unknown>).icon = "weapon";
    (g.slots[2] as Record<string, unknown>).icon = "gadget";
    const root = mount("?seed=abc123", [parseGame(g)]);
    const card = cards(root)[0]!;
    const badgeOf = (slot: string) =>
      card.querySelector(`[data-slot=${slot}] .tile-badge`)?.getAttribute("data-icon") ?? null;
    expect(badgeOf("weapon")).toBe("weapon");
    expect(badgeOf("gadget")).toBe("gadget");
    expect(badgeOf("spec")).toBeNull();
    expect(card.querySelector(".tile-badge")!.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("ui item badges", () => {
  test("an item's own icon overrides its slot icon", () => {
    const g = structuredClone(fixture) as typeof fixture;
    (g.slots[2] as Record<string, unknown>).icon = "gadget";
    g.classes.forEach((c) => c.items.gadget.forEach((i) => { (i as Record<string, unknown>).icon = "defensive"; }));
    const root = mount("?seed=abc123", [parseGame(g)]);
    const icons = [...cards(root)[0]!.querySelectorAll("[data-slot=gadget] .tile-badge")].map((b) => b.getAttribute("data-icon"));
    expect(icons).toEqual(["defensive", "defensive", "defensive"]);
  });
});
