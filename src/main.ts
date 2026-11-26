import "./style.css";
import { parseGame, type Game } from "./core";
import { detectLang, t } from "./ui/i18n";
import { startApp } from "./ui/app";

const modules = import.meta.glob<{ default: unknown }>("../data/games/*.json", { eager: true });
const root = document.getElementById("app") as HTMLElement;

function loadGames(): Game[] {
  return Object.values(modules)
    .map((m) => parseGame(m.default))
    .sort((a, b) => a.name.localeCompare(b.name));
}

try {
  const games = loadGames();
  if (games.length === 0) {
    root.textContent = t(detectLang(null, navigator.language), "noGames");
  } else {
    startApp(root, games, window);
  }
} catch (err: unknown) {
  root.textContent = err instanceof Error ? err.message : String(err);
}
