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
    const select = root.querySelector<HTMLSelectElement>("[data-control=size]")!;
    select.value = "4";
    select.dispatchEvent(new Event("change", { bubbles: true }));
    expect(cards(root)).toHaveLength(4);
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
    expect(root.querySelector("[data-fit=loose]")!.classList.contains("on")).toBe(true);
  });
});
