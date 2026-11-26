import {
  DIFFICULTIES,
  MAX_TEAM,
  MIN_TEAM,
  ROLE_FITS,
  type Game,
  type Item,
  type Lang,
  type PlayerLoadout,
  type RollSettings,
  type Slot,
  type SlotIcon,
} from "../core";
import { LANGS, loc, t, type MessageKey } from "./i18n";
import { slotIconSvg } from "./icons";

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
  /** Player indexes whose cards play the reveal animation on this render. */
  reveal: ReadonlySet<number>;
}

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => ESCAPES[c] ?? c);

type KeyPair = readonly [MessageKey, MessageKey];
const DIFF_KEYS = {
  chill: ["diffChill", "diffChillHint"],
  spicy: ["diffSpicy", "diffSpicyHint"],
  cursed: ["diffCursed", "diffCursedHint"],
} as const satisfies Record<string, KeyPair>;
const FIT_KEYS = {
  strict: ["fitStrict", "fitStrictHint"],
  balanced: ["fitBalanced", "fitBalancedHint"],
  loose: ["fitLoose", "fitLooseHint"],
} as const satisfies Record<string, KeyPair>;

interface SegOption {
  attr: string;
  value: string;
  label: string;
  hint?: string;
  on: boolean;
}

function segmented(label: string, options: SegOption[], extraClass = ""): string {
  const buttons = options
    .map(
      (o) =>
        `<button type="button" class="seg-btn" data-${o.attr}="${esc(o.value)}" aria-pressed="${o.on}"${o.hint ? ` title="${esc(o.hint)}"` : ""}>${esc(o.label)}</button>`,
    )
    .join("");
  return `<div class="ctl ${extraClass}"><span class="ctl-label" aria-hidden="true">${esc(label)}</span><div class="seg" role="group" aria-label="${esc(label)}">${buttons}</div></div>`;
}

function renderHeader(v: ViewState): string {
  const langs = LANGS.map(
    (l) => `<button type="button" class="lang" data-lang="${l}" aria-pressed="${l === v.lang}">${l.toUpperCase()}</button>`,
  ).join("");
  return `<header class="masthead">
    <div class="brand"><h1>${esc(t(v.lang, "title"))}</h1><p>${esc(t(v.lang, "tagline"))}</p></div>
    <div class="masthead-meta">
      <span class="game-tag">${esc(v.game.name)} · ${esc(v.game.season)}</span>
      <div class="langs" role="group" aria-label="${esc(t(v.lang, "language"))}">${langs}</div>
    </div>
  </header>`;
}

function renderGamePicker(v: ViewState): string {
  if (v.games.length < 2) return "";
  const opts = v.games
    .map((g) => `<option value="${esc(g.id)}" ${g.id === v.game.id ? "selected" : ""}>${esc(g.name)}</option>`)
    .join("");
  return `<label class="ctl"><span class="ctl-label">${esc(t(v.lang, "game"))}</span><select data-control="game">${opts}</select></label>`;
}

function renderSettings(v: ViewState): string {
  const s = v.settings;
  const sizes = Array.from({ length: MAX_TEAM - MIN_TEAM + 1 }, (_, i) => i + MIN_TEAM).map((n) => ({
    attr: "size", value: String(n), label: String(n), on: n === s.size,
  }));
  const diffs = DIFFICULTIES.map((d) => ({
    attr: "diff", value: d, label: t(v.lang, DIFF_KEYS[d][0]), hint: t(v.lang, DIFF_KEYS[d][1]), on: d === s.difficulty,
  }));
  const fits = ROLE_FITS.map((f) => ({
    attr: "fit", value: f, label: t(v.lang, FIT_KEYS[f][0]), hint: t(v.lang, FIT_KEYS[f][1]), on: f === s.roleFit,
  }));
  const solo = s.size === 1;
  return `<div class="settings">
    ${renderGamePicker(v)}
    ${segmented(t(v.lang, "teamSize"), sizes)}
    <label class="ctl toggle${solo ? " is-disabled" : ""}" title="${esc(t(v.lang, "synergyHint"))}">
      <span class="ctl-label">${esc(t(v.lang, "synergy"))}</span>
      <span class="switch"><input type="checkbox" role="switch" data-control="synergy" ${s.synergy ? "checked" : ""} ${solo ? "disabled" : ""} /><span class="switch-track" aria-hidden="true"></span></span>
    </label>
    ${s.synergy ? segmented(t(v.lang, "roleFit"), fits) : ""}
    ${segmented(t(v.lang, "difficulty"), diffs, "diff-ctl")}
  </div>`;
}

function renderActions(v: ViewState): string {
  const copyLabel = t(v.lang, v.copyState === "copied" ? "copied" : "copyLink");
  const fallback =
    v.copyState === "fallback"
      ? `<label class="fallback"><span>${esc(t(v.lang, "copyFallback"))}</span><input readonly data-copy-fallback value="${esc(v.url)}" /></label>`
      : "";
  return `<div class="actions">
    <button type="button" class="btn-roll" data-action="roll">${esc(t(v.lang, "roll"))}</button>
    <button type="button" class="btn-ghost" data-action="copy">${esc(copyLabel)}</button>
    <span class="seed" title="seed">#${esc(v.settings.seed)}</span>
    ${fallback}
  </div>`;
}

function badge(icon: SlotIcon | undefined): string {
  return icon ? `<span class="tile-badge" data-icon="${icon}" aria-hidden="true">${slotIconSvg(icon)}</span>` : "";
}

function renderTile(v: ViewState, slot: Slot, item: Item, order: number): string {
  const img = item.image
    ? `<img src="${esc(item.image)}" alt="" width="160" height="160" loading="lazy" decoding="async" referrerpolicy="no-referrer" />`
    : "";
  return `<li class="tile tile-${esc(slot.id)}${item.image ? "" : " no-img"}" data-item="${esc(item.id)}" data-slot="${esc(slot.id)}" style="--d:${order}" title="${esc(loc(v.lang, slot.name))}">
    <div class="tile-art">${img}${badge(item.icon ?? slot.icon)}</div>
    <span class="tile-name" lang="en">${esc(item.name)}</span>
  </li>`;
}

function orderedSlots(game: Game): Slot[] {
  const order = game.displayOrder ?? game.slots.map((s) => s.id);
  return order
    .map((id) => game.slots.find((s) => s.id === id))
    .filter((s): s is Slot => s !== undefined);
}

/** In-game style strip: one labelled group per slot, every item a square tile. */
function renderLoadout(v: ViewState, p: PlayerLoadout): string {
  const cls = v.game.classes.find((c) => c.id === p.classId);
  let order = 0;
  const groups = orderedSlots(v.game).map((slot) => {
    const tiles = (p.slots[slot.id] ?? [])
      .map((id) => cls?.items[slot.id]?.find((i) => i.id === id))
      .filter((item): item is Item => item !== undefined)
      .map((item) => renderTile(v, slot, item, order++));
    return `<div class="group" data-group="${esc(slot.id)}" style="--n:${tiles.length}">
      <h3 class="group-label">${esc(loc(v.lang, slot.name))}</h3>
      <ul class="group-tiles">${tiles.join("")}</ul>
    </div>`;
  });
  const firstSlot = orderedSlots(v.game)[0];
  const first = Math.max(1, firstSlot ? (p.slots[firstSlot.id] ?? []).length : 1);
  const total = Object.values(p.slots).reduce((sum, ids) => sum + ids.length, 0);
  return `<div class="loadout" style="--first:${first};--rest:${Math.max(1, total - first)}">${groups.join("")}</div>`;
}

function renderChallenges(v: ViewState, p: PlayerLoadout): string {
  const items = p.challenges
    .map((id) => v.game.challenges.find((c) => c.id === id))
    .map((c) => (c ? `<li class="rule rule-${c.tier}">${esc(loc(v.lang, c.text))}</li>` : ""))
    .join("");
  if (!items) return "";
  return `<div class="rules-group"><h3 class="group-label">${esc(t(v.lang, "challenges"))}</h3><ul class="rules">${items}</ul></div>`;
}

function renderCard(v: ViewState, p: PlayerLoadout): string {
  const cls = v.game.classes.find((c) => c.id === p.classId);
  const role = p.role === null ? undefined : v.game.roles.find((r) => r.id === p.role);
  const n = String(p.index + 1).padStart(2, "0");
  return `<article class="card${v.reveal.has(p.index) ? " reveal" : ""}" data-player="${p.index}" style="--i:${p.index}">
    <header class="card-head">
      <span class="card-no" aria-hidden="true">${n}</span>
      <div class="card-id">
        <span class="card-meta">
          <span class="card-player">${esc(t(v.lang, "player", { n: p.index + 1 }))}</span>
          ${role ? `<span class="card-role">${esc(loc(v.lang, role.name))}</span>` : ""}
        </span>
        <h2 class="card-class">${esc(cls?.name ?? p.classId)}</h2>
      </div>
      <button type="button" class="btn-reroll" data-action="reroll" data-index="${p.index}" aria-label="${esc(t(v.lang, "reroll"))} · ${esc(t(v.lang, "player", { n: p.index + 1 }))}" title="${esc(t(v.lang, "reroll"))}">
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v5h-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"/></svg>
      </button>
    </header>
    <div class="card-body">${renderLoadout(v, p)}</div>
    ${renderChallenges(v, p)}
  </article>`;
}

function renderFooter(v: ViewState): string {
  const credit = v.game.credit ? `<p>${esc(loc(v.lang, v.game.credit))}</p>` : "";
  return `<footer class="foot">${credit}</footer>`;
}

export function renderApp(v: ViewState): string {
  const warning = v.seasonWarning
    ? `<p class="warn" role="status" data-season-warning>${esc(t(v.lang, "seasonMismatch", { link: v.seasonWarning, current: v.game.season }))}</p>`
    : "";
  return `${renderHeader(v)}
    <section class="console" aria-label="${esc(t(v.lang, "roll"))}">${renderSettings(v)}${renderActions(v)}</section>
    ${warning}
    <main class="team team-${v.settings.size}">${v.team.map((p) => renderCard(v, p)).join("")}</main>
    ${renderFooter(v)}`;
}
