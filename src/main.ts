import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/800.css";
import "@fontsource/barlow-condensed/700-italic.css";
import "@fontsource/barlow/400.css";
import "./style.css";
import { detectLang, t } from "./ui/i18n";
import { startApp } from "./ui/app";
import { loadGames } from "./ui/games";

const modules = import.meta.glob<{ default: unknown }>("../data/games/*.json", { eager: true });
const root = document.getElementById("app") as HTMLElement;

try {
  const games = loadGames(modules);
  if (games.length === 0) {
    root.textContent = t(detectLang(null, navigator.language), "noGames");
  } else {
    startApp(root, games, window);
  }
} catch (err: unknown) {
  root.textContent = err instanceof Error ? err.message : String(err);
}
