export type Dim = "count" | "volume" | "mass" | "length";

/** A quantity in integer thousandths of the base unit (each, ml or g). */
export interface Quantity {
  milli: number;
  dim: Dim;
}

interface UnitDef { dim: Dim; num: number; den: number }

// factor to base unit = num/den
const UNITS: Record<string, UnitDef> = {
  ml: { dim: "volume", num: 1, den: 1 },
  cm3: { dim: "volume", num: 1, den: 1 },
  cc: { dim: "volume", num: 1, den: 1 },
  cl: { dim: "volume", num: 10, den: 1 },
  dl: { dim: "volume", num: 100, den: 1 },
  l: { dim: "volume", num: 1000, den: 1 },
  litre: { dim: "volume", num: 1000, den: 1 },
  litres: { dim: "volume", num: 1000, den: 1 },
  liter: { dim: "volume", num: 1000, den: 1 },
  dm3: { dim: "volume", num: 1000, den: 1 },
  ul: { dim: "volume", num: 1, den: 1000 },
  µl: { dim: "volume", num: 1, den: 1000 },
  g: { dim: "mass", num: 1, den: 1 },
  gram: { dim: "mass", num: 1, den: 1 },
  grams: { dim: "mass", num: 1, den: 1 },
  kg: { dim: "mass", num: 1000, den: 1 },
  mg: { dim: "mass", num: 1, den: 1000 },
  m: { dim: "length", num: 1, den: 1 },
  metre: { dim: "length", num: 1, den: 1 },
  metres: { dim: "length", num: 1, den: 1 },
  meter: { dim: "length", num: 1, den: 1 },
  meters: { dim: "length", num: 1, den: 1 },
  cm: { dim: "length", num: 1, den: 100 },
  mm: { dim: "length", num: 1, den: 1000 },
  each: { dim: "count", num: 1, den: 1 },
  ea: { dim: "count", num: 1, den: 1 },
  item: { dim: "count", num: 1, den: 1 },
  items: { dim: "count", num: 1, den: 1 },
  pc: { dim: "count", num: 1, den: 1 },
  pcs: { dim: "count", num: 1, den: 1 },
  piece: { dim: "count", num: 1, den: 1 },
  pieces: { dim: "count", num: 1, den: 1 },
  "": { dim: "count", num: 1, den: 1 },
};

export const BASE_UNIT: Record<Dim, string> = { count: "each", volume: "ml", mass: "g", length: "m" };

/** "0.25" -> 250 (thousandths), exact. */
function decimalToMilli(s: string): number {
  const m = /^(\d*)(?:\.(\d*))?$/.exec(s);
  if (!m || (m[1] === "" && (m[2] ?? "") === "")) throw new Error(`Not a number: "${s}"`);
  const whole = Number(m[1] || "0");
  const frac = (m[2] ?? "").slice(0, 6).padEnd(6, "0");
  // thousandths with extra precision then rounded
  return whole * 1000 + Math.round(Number(frac) / 1000);
}

export function unitDef(unit: string): UnitDef | undefined {
  return UNITS[unit.trim().toLowerCase().replace(/\.$/, "")];
}

/** Build a Quantity from a number string and a unit word. */
export function quantityOf(amount: string | number, unit = ""): Quantity {
  const def = unitDef(unit);
  if (!def) throw new Error(`Unknown unit "${unit}"`);
  const base = decimalToMilli(String(amount).trim());
  const milli = (base * def.num) / def.den;
  return { milli: Math.round(milli), dim: def.dim };
}

/** Parse "250ml", "250 mL", "0.25 L", "1kg", "10", "10 each". Throws when unparseable. */
export function parseQuantity(input: string): Quantity {
  const s = input.trim().toLowerCase().replace(/,/g, "");
  const m = /^(\d*\.?\d+)\s*([a-zµ0-9]*)\.?$/.exec(s);
  if (!m) throw new Error(`Not a quantity: "${input}"`);
  return quantityOf(m[1]!, m[2] ?? "");
}

/** Whole-number value in base units, e.g. 250000 milli -> 250. */
export function baseValue(q: Quantity): number {
  return q.milli / 1000;
}

export function formatQuantity(q: Quantity): string {
  const v = baseValue(q);
  const n = Number.isInteger(v) ? String(v) : String(Number(v.toFixed(3)));
  return q.dim === "count" ? n : `${n} ${BASE_UNIT[q.dim]}`;
}

/** Whole packs needed to cover `need`. Same dimension only. Exact integer ceil. */
export function packsFor(need: Quantity, pack: Quantity): number {
  if (need.dim !== pack.dim) throw new Error("dimension mismatch");
  if (pack.milli <= 0) throw new Error("empty pack");
  return Math.ceil(need.milli / pack.milli) || 0;
}

/**
 * Lower-case and rewrite unit mentions in free text so equal sizes read the same:
 * "Beaker 250 mL" and "beaker 0.25 L" both become "beaker 250 ml".
 * Molarity ("0.1 M") and percentages are left alone.
 */
export function normaliseText(text: string): string {
  let s = text.toLowerCase().replace(/[‐–—]/g, "-").replace(/\s+/g, " ").trim();
  s = s.replace(/(\d*\.?\d+)\s*(ml|cm3|cl|dl|litres?|liters?|l|dm3|kg|mg|g)\b/g, (_all, num: string, unit: string) => {
    const q = quantityOf(num, unit);
    return formatQuantity(q);
  });
  return s;
}
