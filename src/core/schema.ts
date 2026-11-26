import { z } from "zod";

export type Lang = "tr" | "en";
export type Difficulty = "chill" | "spicy" | "cursed";
export const DIFFICULTIES: readonly Difficulty[] = ["chill", "spicy", "cursed"];

/** How strongly a synergy role steers each slot: probability of drawing from the role pool. */
export type RoleFit = "strict" | "balanced" | "loose";
export const ROLE_FITS: readonly RoleFit[] = ["strict", "balanced", "loose"];
export const ROLE_FIT_CHANCE: Record<RoleFit, number> = { strict: 1, balanced: 0.7, loose: 0.4 };
export const DEFAULT_ROLE_FIT: RoleFit = "balanced";

/** Built-in badge glyphs: slot-level defaults plus item categories. */
export const SLOT_ICONS = ["weapon", "specialization", "gadget", "offensive", "defensive", "utility"] as const;
export type SlotIcon = (typeof SLOT_ICONS)[number];

const id = z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "id must be lowercase kebab-case");
const LocalizedTextSchema = z.object({ tr: z.string().min(1), en: z.string().min(1) });

const ItemSchema = z.object({
  id,
  name: z.string().min(1),
  roles: z.array(id).default([]),
  modes: z.array(z.string()).default([]),
  /** Optional icon; https only so data can never inject other schemes into the page. */
  image: z
    .string()
    .regex(/^https:\/\/[^\s"'<>]+$/, "image must be an https URL")
    .optional(),
  /** Badge glyph for this item; falls back to its slot's icon. */
  icon: z.enum(SLOT_ICONS).optional(),
});

const BaseGameSchema = z.object({
  id,
  name: z.string().min(1),
  season: z.string().min(1),
  /** Ownership / non-affiliation notice shown in the footer. */
  credit: LocalizedTextSchema.optional(),
  roles: z.array(z.object({ id, name: LocalizedTextSchema })).min(1),
  slots: z
    .array(
      z.object({
        id,
        name: LocalizedTextSchema,
        count: z.number().int().min(1),
        /** Built-in badge glyph shown on the tile (never raw markup from data). */
        icon: z.enum(SLOT_ICONS).optional(),
      }),
    )
    .min(1),
  classes: z
    .array(z.object({ id, name: z.string().min(1), items: z.record(z.string(), z.array(ItemSchema)) }))
    .min(1),
  challenges: z.array(
    z.object({ id, text: LocalizedTextSchema, tier: z.enum(["spicy", "cursed"]) }),
  ),
  compositions: z.record(z.string(), z.array(z.array(id))).default({}),
  /** UI order of slots; rolling always uses `slots` order so links stay stable. */
  displayOrder: z.array(id).optional(),
});

type RawGame = z.infer<typeof BaseGameSchema>;

function duplicates(ids: readonly string[]): string[] {
  return ids.filter((v, i) => ids.indexOf(v) !== i);
}

function checkClasses(g: RawGame, issue: (msg: string) => void): void {
  const roleIds = new Set(g.roles.map((r) => r.id));
  const slotIds = g.slots.map((s) => s.id);
  for (const c of g.classes) {
    for (const key of Object.keys(c.items)) {
      if (!slotIds.includes(key)) issue(`classes[${c.id}].items.${key}: unknown slot`);
    }
    for (const slot of g.slots) {
      const items = c.items[slot.id];
      if (!items) {
        issue(`classes[${c.id}].items.${slot.id}: missing slot`);
        continue;
      }
      if (items.length < slot.count) {
        issue(`classes[${c.id}].items.${slot.id}: ${items.length} items < count ${slot.count}`);
      }
      for (const dup of duplicates(items.map((i) => i.id))) {
        issue(`classes[${c.id}].items.${slot.id}: duplicate item id "${dup}"`);
      }
      for (const item of items) {
        for (const r of item.roles) {
          if (!roleIds.has(r)) issue(`classes[${c.id}].items.${slot.id}[${item.id}]: unknown role "${r}"`);
        }
      }
    }
  }
}

function checkGame(g: RawGame, ctx: z.RefinementCtx): void {
  const issue = (message: string): void => ctx.addIssue({ code: "custom", message });
  const roleIds = new Set(g.roles.map((r) => r.id));

  for (const [label, ids] of [
    ["roles", g.roles.map((r) => r.id)],
    ["slots", g.slots.map((s) => s.id)],
    ["classes", g.classes.map((c) => c.id)],
    ["challenges", g.challenges.map((c) => c.id)],
  ] as const) {
    for (const dup of duplicates(ids)) issue(`${label}: duplicate id "${dup}"`);
  }

  checkClasses(g, issue);

  if (g.displayOrder) {
    const slotIds = g.slots.map((s) => s.id);
    const ok =
      g.displayOrder.length === slotIds.length &&
      new Set(g.displayOrder).size === slotIds.length &&
      g.displayOrder.every((s) => slotIds.includes(s));
    if (!ok) issue(`displayOrder: must list each slot id exactly once (${slotIds.join(", ")})`);
  }

  if (!g.challenges.some((c) => c.tier === "spicy")) issue("challenges: need at least one spicy");
  if (!g.challenges.some((c) => c.tier === "cursed")) issue("challenges: need at least one cursed");
  if (g.challenges.length < 2) issue("challenges: need at least two in total");

  for (const [size, templates] of Object.entries(g.compositions)) {
    if (!/^[2-5]$/.test(size)) issue(`compositions.${size}: key must be 2..5`);
    templates.forEach((tpl, i) => {
      if (tpl.length !== Number(size)) issue(`compositions.${size}[${i}]: length ${tpl.length} != ${size}`);
      for (const r of tpl) if (!roleIds.has(r)) issue(`compositions.${size}[${i}]: unknown role "${r}"`);
    });
  }
}

export const GameSchema = BaseGameSchema.superRefine(checkGame);

export type Game = z.infer<typeof GameSchema>;
export type Item = z.infer<typeof ItemSchema>;
export type LocalizedText = z.infer<typeof LocalizedTextSchema>;
export type Slot = Game["slots"][number];
export type GameClass = Game["classes"][number];
export type Role = Game["roles"][number];
export type Challenge = Game["challenges"][number];

export function parseGame(json: unknown): Game {
  const result = GameSchema.safeParse(json);
  if (result.success) return result.data;
  const lines = result.error.issues.map((i) => {
    const path = i.path.length > 0 ? `${i.path.join(".")}: ` : "";
    return `- ${path}${i.message}`;
  });
  throw new Error(`Invalid game data:\n${lines.join("\n")}`);
}
