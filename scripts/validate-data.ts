import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseGame } from "../src/core/schema";

const DATA_DIR = join(import.meta.dirname, "..", "data", "games");

function validateAll(): string[] {
  const errors: string[] = [];
  const files = readdirSync(DATA_DIR).filter((f) => f.endsWith(".json"));
  if (files.length === 0) {
    process.stderr.write(`warning: no game files in ${DATA_DIR}\n`);
    return errors;
  }
  const seen = new Set<string>();
  for (const file of files) {
    try {
      const game = parseGame(JSON.parse(readFileSync(join(DATA_DIR, file), "utf8")));
      if (basename(file, ".json") !== game.id) errors.push(`${file}: file name must equal id "${game.id}"`);
      if (seen.has(game.id)) errors.push(`${file}: duplicate game id "${game.id}"`);
      seen.add(game.id);
      process.stdout.write(`ok  ${file} (${game.name}, season ${game.season})\n`);
    } catch (err: unknown) {
      errors.push(`${file}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  return errors;
}

const errors = validateAll();
if (errors.length > 0) {
  process.stderr.write(`${errors.join("\n")}\n`);
  process.exit(1);
}
