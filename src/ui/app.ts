import {
  DIFFICULTIES,
  MAX_TEAM,
  MIN_TEAM,
  newSeed,
  normalizeRerolls,
  parseSettings,
  ROLE_FITS,
  rollTeam,
  serializeSettings,
  type Difficulty,
  type Game,
  type Lang,
  type RoleFit,
  type RollSettings,
} from "../core";
import { detectLang, saveLang } from "./i18n";
import { renderApp, type CopyState } from "./render";

interface AppState {
  settings: RollSettings;
  lang: Lang;
  seasonWarning: string | null;
  copyState: CopyState;
}

type Reveal = ReadonlySet<number>;
const NO_REVEAL: Reveal = new Set();
const FOCUS_ATTRS = ["action", "index", "size", "diff", "fit", "lang", "control"] as const;

function safeStorage(win: Window): Storage | null {
  try {
    return win.localStorage;
  } catch {
    return null;
  }
}

/** A selector that finds "the same" control again after a full re-render. */
function focusSelector(el: Element | null, root: HTMLElement): string | null {
  if (!(el instanceof HTMLElement) || !root.contains(el)) return null;
  const parts = FOCUS_ATTRS.filter((a) => el.dataset[a] !== undefined).map(
    (a) => `[data-${a}="${CSS.escape(el.dataset[a] as string)}"]`,
  );
  return parts.length > 0 ? parts.join("") : null;
}

const allPlayers = (size: number): Reveal => new Set(Array.from({ length: size }, (_, i) => i));

export function startApp(root: HTMLElement, games: readonly Game[], win: Window): void {
  const storage = safeStorage(win);
  const findGame = (id: string): Game => games.find((g) => g.id === id) ?? (games[0] as Game);

  /** Reads settings from the current URL; normalizes the address bar when it had no valid seed. */
  const readLink = (): Pick<AppState, "settings" | "seasonWarning"> => {
    const parsed = parseSettings(win.location.search, games.map((g) => g.id));
    const game = findGame(parsed.settings.gameId);
    if (!parsed.hadSeed) win.history.replaceState(null, "", serializeSettings(parsed.settings, game.season));
    const stale = parsed.linkSeason !== null && parsed.linkSeason !== game.season;
    return { settings: parsed.settings, seasonWarning: stale ? parsed.linkSeason : null };
  };

  let state: AppState = { ...readLink(), lang: detectLang(storage, win.navigator.language), copyState: "idle" };

  const url = (): string => {
    const game = findGame(state.settings.gameId);
    return `${win.location.origin}${win.location.pathname}${serializeSettings(state.settings, game.season)}`;
  };

  const render = (reveal: Reveal = NO_REVEAL): void => {
    const focusKey = focusSelector(win.document.activeElement, root);
    const game = findGame(state.settings.gameId);
    root.innerHTML = renderApp({
      games,
      game,
      settings: state.settings,
      team: rollTeam(game, state.settings),
      lang: state.lang,
      seasonWarning: state.seasonWarning,
      copyState: state.copyState,
      url: url(),
      reveal,
    });
    win.document.documentElement.lang = state.lang;
    if (focusKey) root.querySelector<HTMLElement>(focusKey)?.focus();
  };

  const update = (
    patch: Partial<RollSettings>,
    mode: "push" | "replace",
    extra: Partial<AppState> = {},
    reveal: Reveal = NO_REVEAL,
  ): void => {
    const merged = { ...state.settings, ...patch };
    const settings: RollSettings = {
      ...merged,
      synergy: merged.size > 1 && merged.synergy,
      rerolls: normalizeRerolls(merged.rerolls, merged.size),
    };
    state = { ...state, copyState: "idle", ...extra, settings };
    const query = serializeSettings(settings, findGame(settings.gameId).season);
    if (mode === "push") win.history.pushState(null, "", query);
    else win.history.replaceState(null, "", query);
    render(reveal);
  };

  const copyLink = async (): Promise<void> => {
    try {
      if (!win.navigator.clipboard) throw new Error("clipboard unavailable");
      await win.navigator.clipboard.writeText(url());
      state = { ...state, copyState: "copied" };
    } catch {
      state = { ...state, copyState: "fallback" };
    }
    render();
    root.querySelector<HTMLInputElement>("[data-copy-fallback]")?.select();
  };

  const onButton = (el: HTMLElement): void => {
    const { action, diff, fit, lang, size } = el.dataset;
    if (action === "roll") {
      update({ seed: newSeed(), rerolls: [] }, "push", { seasonWarning: null }, allPlayers(state.settings.size));
    } else if (action === "reroll") {
      const i = Number(el.dataset.index);
      update({ rerolls: state.settings.rerolls.map((r, j) => (j === i ? r + 1 : r)) }, "replace", {}, new Set([i]));
    } else if (action === "copy") {
      void copyLink();
    } else if (size !== undefined) {
      const n = Number(size);
      if (Number.isInteger(n) && n >= MIN_TEAM && n <= MAX_TEAM) update({ size: n }, "replace");
    } else if (diff && DIFFICULTIES.includes(diff as Difficulty)) {
      update({ difficulty: diff as Difficulty }, "replace");
    } else if (fit && ROLE_FITS.includes(fit as RoleFit)) {
      update({ roleFit: fit as RoleFit }, "replace");
    } else if (lang === "tr" || lang === "en") {
      state = { ...state, lang };
      saveLang(storage, lang);
      render();
    }
  };

  root.addEventListener("click", (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("button");
    if (el) onButton(el);
  });

  root.addEventListener("change", (e) => {
    const el = e.target as HTMLInputElement | HTMLSelectElement;
    const control = el.dataset.control;
    if (control === "synergy") update({ synergy: (el as HTMLInputElement).checked }, "replace");
    else if (control === "game") update({ gameId: el.value, rerolls: [] }, "replace", { seasonWarning: null });
  });

  // Image errors don't bubble; capture them so a dead icon becomes a clean text tile.
  root.addEventListener(
    "error",
    (e) => {
      if (e.target instanceof HTMLImageElement) e.target.closest("[data-item]")?.classList.add("no-img");
    },
    true,
  );

  win.addEventListener("popstate", () => {
    state = { ...state, ...readLink(), copyState: "idle" };
    render();
  });

  render();
}
