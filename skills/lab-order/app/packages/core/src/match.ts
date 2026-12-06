import { normaliseText } from "./units.js";
import type { LineItem } from "./types.js";

export type MatchQuality = "same" | "check" | "unsure";

/** "Beaker, low form, 0.25 L" -> "beaker-low-form-250-ml". Used as the match-group key. */
export function slug(text: string): string {
  return normaliseText(text).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/**
 * How many single items a description that names a pack stands for: "… – Pack of 10" -> 10, "Pack 6" -> 6, "Pk 10" -> 10,
 * "x 3 Units" -> 3, "(x2)" -> 2. Anything else is one. A size like "10 x 4mm" is not a pack.
 */
export function packCountIn(text: string): number {
  const m = /\bpack of (\d+)\b|\bpack (\d+)\b|\bpk\.? ?(\d+)\b|\bx ?(\d+) units?\b|\(x ?(\d+)\)/i.exec(text);
  const n = m ? Number(m.slice(1).find((g) => g !== undefined)) : 1;
  return n >= 1 && n <= 1000 ? n : 1;
}

const STOP = new Set(["x", "of", "pack", "the", "and", "a", "an", "with", "for", "in", "pk"]);

/** molar strength: "2 M" and "2M" are the same solution. The number is kept exactly as written (no Number()), because stored
 *  keys spell "0.01M" as "0 01m" and must still meet the description's tokens ("0", "01m"). */
const molar = (s: string) => s.replace(/(^|[^\d.])(\d*\.?\d+)\s+m\b/g, (_all, pre: string, num: string) => `${pre}${num}m`);

export function tokens(text: string): Set<string> {
  return new Set(
    molar(normaliseText(text)).split(/[^a-z0-9]+/).filter((t) => t && !STOP.has(t))
      .map((t) => (t.length > 3 && t.endsWith("s") && !t.endsWith("ss") ? t.slice(0, -1) : t)),
  );
}

/**
 * Canonical key for "the same item on a list": word order, punctuation and unit spelling don't matter;
 * size, strength and grade do. Works on descriptions and on stored slugs alike, so old keys re-key on read.
 */
export function itemKey(text: string): string {
  return [...tokens(text.replace(/-/g, " "))].sort().join("-");
}

export interface Matchable {
  productId: number;
  name: string;
  itemKey?: string | undefined;
  /** pack size, e.g. "500 g": counts as part of the name when the name leaves it out */
  unitLabel?: string | undefined;
}

/**
 * M1 deterministic matching:
 *  - confirmed by the technician, or item key equals the line's slug -> "same"
 *  - every line word appears in the product name -> "check"
 *  - otherwise not a candidate (undefined)
 */
export function matchQuality(line: LineItem, p: Matchable, confirmed?: Set<number>): MatchQuality | undefined {
  if (confirmed?.has(p.productId)) return "same";
  if (p.itemKey && itemKey(p.itemKey) === itemKey(line.description)) return "same";
  const lt = tokens(line.description);
  const pt = tokens(`${p.name} ${p.unitLabel ?? ""}`);
  if (lt.size === 0) return undefined;
  for (const t of lt) if (!pt.has(t)) return undefined;
  return "check";
}
