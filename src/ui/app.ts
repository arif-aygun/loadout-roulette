import {
  DIFFICULTIES,
  newSeed,
  normalizeRerolls,
  parseSettings,
  ROLE_FITS,
  rollTeam,
  serializeSettings,
  type Difficulty,
  type RoleFit,
  type Game,
  type Lang,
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

function safeStorage(win: Window): Storage | null {
  try {
    return win.localStorage;
  } catch {
    return null;
  }
}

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

  let state: AppState = {
    ...readLink(),
    lang: detectLang(storage, win.navigator.language),
    copyState: "idle",
  };

  const url = (): string => {
    const game = findGame(state.settings.gameId);
    return `${win.location.origin}${win.location.pathname}${serializeSettings(state.settings, game.season)}`;
  };

  const render = (): void => {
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
    });
    win.document.documentElement.lang = state.lang;
  };

  const update = (patch: Partial<RollSettings>, mode: "push" | "replace", extra: Partial<AppState> = {}): void => {
    const merged = { ...state.settings, ...patch };
    const size = merged.size;
    const settings: RollSettings = {
      ...merged,
      synergy: size > 1 && merged.synergy,
      rerolls: normalizeRerolls(merged.rerolls, size),
    };
    state = { ...state, copyState: "idle", ...extra, settings };
    const game = findGame(settings.gameId);
    const query = serializeSettings(settings, game.season);
    if (mode === "push") win.history.pushState(null, "", query);
    else win.history.replaceState(null, "", query);
    render();
  };

  const copyLink = async (): Promise<void> => {
    const link = url();
    try {
      if (!win.navigator.clipboard) throw new Error("clipboard unavailable");
      await win.navigator.clipboard.writeText(link);
      state = { ...state, copyState: "copied" };
    } catch {
      state = { ...state, copyState: "fallback" };
    }
    render();
    root.querySelector<HTMLInputElement>("[data-copy-fallback]")?.select();
  };

  root.addEventListener("click", (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("button");
    if (!el) return;
    const action = el.dataset.action;
    if (action === "roll") {
      update({ seed: newSeed(), rerolls: [] }, "push", { seasonWarning: null });
    } else if (action === "reroll") {
      const i = Number(el.dataset.index);
      update({ rerolls: state.settings.rerolls.map((r, j) => (j === i ? r + 1 : r)) }, "replace");
    } else if (action === "copy") {
      void copyLink();
    } else if (el.dataset.diff && DIFFICULTIES.includes(el.dataset.diff as Difficulty)) {
      update({ difficulty: el.dataset.diff as Difficulty }, "replace");
    } else if (el.dataset.fit && ROLE_FITS.includes(el.dataset.fit as RoleFit)) {
      update({ roleFit: el.dataset.fit as RoleFit }, "replace");
    } else if (el.dataset.lang === "tr" || el.dataset.lang === "en") {
      state = { ...state, lang: el.dataset.lang };
      saveLang(storage, state.lang);
      render();
    }
  });

  root.addEventListener("change", (e) => {
    const el = e.target as HTMLInputElement | HTMLSelectElement;
    const control = el.dataset.control;
    if (control === "size") update({ size: Number(el.value) }, "replace");
    else if (control === "synergy") update({ synergy: (el as HTMLInputElement).checked }, "replace");
    else if (control === "game") update({ gameId: el.value, rerolls: [] }, "replace", { seasonWarning: null });
  });

  win.addEventListener("popstate", () => {
    state = { ...state, ...readLink(), copyState: "idle" };
    render();
  });

  render();
}
