import { packsFor, formatQuantity } from "../units.js";
import type { LineItem } from "../types.js";
import type { Candidate, CostedCandidate } from "./types.js";

/**
 * Whole packs needed for the line, or undefined when units can't be reconciled.
 * A count line ("2 × copper sulfate 500 g") against a mass/volume pack counts packs,
 * but only when the description names that pack size.
 */
export function packsNeeded(line: LineItem, c: Candidate): number | undefined {
  if (line.qty.dim === c.pack.dim) return packsFor(line.qty, c.pack);
  if (line.qty.dim === "count") {
    const count = Math.ceil(line.qty.milli / 1000);
    const size = formatQuantity(c.pack); // e.g. "500 g", "2500 ml"
    if (line.normalisedDescription.includes(size)) return count;
    // the list names a size in the same unit ("marble chips 500 g" x 1): buy enough packs to cover it
    const unit = c.pack.dim === "volume" ? "ml" : c.pack.dim === "mass" ? "g" : c.pack.dim === "length" ? "m" : undefined;
    // lengths aren't rewritten by normaliseText (so "1 M" molarity stays put), so "10m" and "10 m" are both accepted for them
    const sep = c.pack.dim === "length" ? "\\s?" : " ";
    const m = unit ? new RegExp(`(\\d*\\.?\\d+)${sep}${unit}\\b`).exec(line.normalisedDescription) : null;
    if (m) return Math.ceil((count * Math.round(Number(m[1]) * 1000)) / c.pack.milli);
    // no size on the list at all ("copper sulphate"): count packs, and the match stays "Check this"
    if (!/\d\s*(ml|g)\b/.test(line.normalisedDescription)) return count;
  }
  return undefined;
}

export function cost(line: LineItem, c: Candidate): CostedCandidate | undefined {
  const packs = packsNeeded(line, c);
  if (packs === undefined) return undefined;
  return { ...c, packs, goodsPence: packs * c.pricePence };
}
