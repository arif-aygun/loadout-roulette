import {
  DIFFICULTIES,
  MAX_TEAM,
  MIN_TEAM,
  ROLE_FITS,
  type Game,
  type Lang,
  type PlayerLoadout,
  type RollSettings,
} from "../core";
import { LANGS, loc, t, type MessageKey } from "./i18n";

export type CopyState = "idle" | "copied" | "fallback";

export interface ViewState {
  games: readonly Game[];
  game: Game;
  settings: RollSettings;
  team: PlayerLoadout[];
  lang: Lang;
  seasonWarning: string | null;
  copyState: CopyState;
  url: string;
}

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);

const DIFF_KEYS = {
  chill: ["diffChill", "diffChillHint"],
  spicy: ["diffSpicy", "diffSpicyHint"],
  cursed: ["diffCursed", "diffCursedHint"],
} as const satisfies Record<string, readonly [MessageKey, MessageKey]>;

const FIT_KEYS = {
  strict: ["fitStrict", "fitStrictHint"],
  balanced: ["fitBalanced", "fitBalancedHint"],
  loose: ["fitLoose", "fitLooseHint"],
} as const satisfies Record<string, readonly [MessageKey, MessageKey]>;

function renderRoleFit(v: ViewState): string {
  if (!v.settings.synergy) return "";
  const buttons = ROLE_FITS.map((f) => {
    const [label, hint] = FIT_KEYS[f];
    return `<button type="button" class="diff ${f === v.settings.roleFit ? "on" : ""}" data-fit="${f}" title="${esc(t(v.lang, hint))}">${esc(t(v.lang, label))}</button>`;
  }).join("");
  return `<div class="field"><span>${esc(t(v.lang, "roleFit"))}</span><div class="diffs">${buttons}</div></div>`;
}

function renderHeader(v: ViewState): string {
  const langs = LANGS.map(
    (l) => `<button type="button" class="lang ${l === v.lang ? "on" : ""}" data-lang="${l}">${l.toUpperCase()}</button>`,
  ).join("");
  return `<header class="top">
    <div><h1>${esc(t(v.lang, "title"))}</h1><p class="tag">${esc(t(v.lang, "tagline"))}</p></div>
    <div class="langs" role="group" aria-label="${esc(t(v.lang, "language"))}">${langs}</div>
  </header>`;
}

function renderGamePicker(v: ViewState): string {
  if (v.games.length < 2) return "";
  const opts = v.games
    .map((g) => `<option value="${esc(g.id)}" ${g.id === v.game.id ? "selected" : ""}>${esc(g.name)}</option>`)
    .join("");
  return `<label class="field"><span>${esc(t(v.lang, "game"))}</span><select data-control="game">${opts}</select></label>`;
}

function renderControls(v: ViewState): string {
  const s = v.settings;
  const sizes = Array.from({ length: MAX_TEAM - MIN_TEAM + 1 }, (_, i) => i + MIN_TEAM)
    .map((n) => `<option value="${n}" ${n === s.size ? "selected" : ""}>${n}</option>`)
    .join("");
  const diffs = DIFFICULTIES.map((d) => {
    const [label, hint] = DIFF_KEYS[d];
    return `<button type="button" class="diff diff-${d} ${d === s.difficulty ? "on" : ""}" data-diff="${d}" title="${esc(t(v.lang, hint))}">${esc(t(v.lang, label))}</button>`;
  }).join("");
  return `<section class="controls">
    ${renderGamePicker(v)}
    <label class="field"><span>${esc(t(v.lang, "teamSize"))}</span><select data-control="size">${sizes}</select></label>
    <label class="check ${s.size === 1 ? "disabled" : ""}" title="${esc(t(v.lang, "synergyHint"))}">
      <input type="checkbox" data-control="synergy" ${s.synergy ? "checked" : ""} ${s.size === 1 ? "disabled" : ""} />
      <span>${esc(t(v.lang, "synergy"))}</span>
    </label>
    ${renderRoleFit(v)}
    <div class="field"><span>${esc(t(v.lang, "difficulty"))}</span><div class="diffs">${diffs}</div></div>
    <div class="actions">
      <button type="button" class="roll" data-action="roll">${esc(t(v.lang, "roll"))}</button>
      <button type="button" class="copy" data-action="copy">${esc(t(v.lang, v.copyState === "copied" ? "copied" : "copyLink"))}</button>
    </div>
    ${v.copyState === "fallback" ? `<label class="fallback"><span>${esc(t(v.lang, "copyFallback"))}</span><input readonly data-copy-fallback value="${esc(v.url)}" /></label>` : ""}
  </section>`;
}

function renderCard(v: ViewState, p: PlayerLoadout): string {
  const cls = v.game.classes.find((c) => c.id === p.classId);
  const role = p.role === null ? undefined : v.game.roles.find((r) => r.id === p.role);
  const slots = v.game.slots
    .map((slot) => {
      const items = (p.slots[slot.id] ?? [])
        .map((id) => cls?.items[slot.id]?.find((i) => i.id === id))
        .map((item) => (item ? `<li data-item="${esc(item.id)}">${esc(item.name)}</li>` : ""))
        .join("");
      return `<div class="slot"><h4>${esc(loc(v.lang, slot.name))}</h4><ul>${items}</ul></div>`;
    })
    .join("");
  const challenges = p.challenges
    .map((id) => v.game.challenges.find((c) => c.id === id))
    .map((c) => (c ? `<li class="tier-${c.tier}">${esc(loc(v.lang, c.text))}</li>` : ""))
    .join("");
  return `<article class="card" data-player="${p.index}">
    <header>
      <span class="who">${esc(t(v.lang, "player", { n: p.index + 1 }))}</span>
      ${role ? `<span class="role">${esc(loc(v.lang, role.name))}</span>` : ""}
      <button type="button" class="reroll" data-action="reroll" data-index="${p.index}" title="${esc(t(v.lang, "reroll"))}" aria-label="${esc(t(v.lang, "reroll"))}">&#x21bb;</button>
    </header>
    <h3 class="cls">${esc(cls?.name ?? p.classId)}</h3>
    ${slots}
    ${challenges ? `<div class="challenges"><h4>${esc(t(v.lang, "challenges"))}</h4><ul>${challenges}</ul></div>` : ""}
  </article>`;
}

export function renderApp(v: ViewState): string {
  const warning = v.seasonWarning
    ? `<p class="warn" data-season-warning>${esc(t(v.lang, "seasonMismatch", { link: v.seasonWarning, current: v.game.season }))}</p>`
    : "";
  return `${renderHeader(v)}${renderControls(v)}${warning}
    <section class="team size-${v.settings.size}">${v.team.map((p) => renderCard(v, p)).join("")}</section>`;
}
