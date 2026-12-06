/** All money is integer pence. Never multiply floats by 100. */
export type Pence = number;

/** Parse "18.40", "£18.4", "1,234.5" or 18.4 into pence. Throws on anything else. */
export function parsePence(input: string | number): Pence {
  const raw = typeof input === "number" ? String(input) : input;
  const s = raw.trim().replace(/^£/, "").replace(/,/g, "").trim();
  const m = /^(-)?(\d+)(?:\.(\d{1,2}))?$/.exec(s);
  if (!m) throw new Error(`Not a price: "${raw}"`);
  const pounds = Number(m[2]);
  const pence = Number((m[3] ?? "").padEnd(2, "0") || "0");
  const v = pounds * 100 + pence;
  return m[1] ? -v : v;
}

/** 5520 -> "£55.20" */
export function formatGBP(p: Pence, symbol = true): string {
  const neg = p < 0;
  const abs = Math.abs(p);
  const pounds = Math.floor(abs / 100).toLocaleString("en-GB");
  const s = `${pounds}.${String(abs % 100).padStart(2, "0")}`;
  return `${neg ? "-" : ""}${symbol ? "£" : ""}${s}`;
}

/** Pence to a plain number of pounds for spreadsheet cells, e.g. 5520 -> 55.2 */
export function toPounds(p: Pence): number {
  return Math.round(p) / 100;
}

/** True when a <= b * (1 + bp/10000). Inclusive, integer maths. bp = basis points (500 = 5%). */
export function withinPercent(a: Pence, b: Pence, bp: number): boolean {
  return a * 10000 <= b * (10000 + bp);
}

/** True when `now` is strictly more than bp above `before`. */
export function risesOver(now: number, before: number, bp: number): boolean {
  return now * 10000 > before * (10000 + bp);
}

/** VAT on a net amount at a rate in basis points (2000 = 20%), rounded half up. */
export function vatPence(net: Pence, rateBp: number): Pence {
  const x = net * rateBp;
  return Math.floor((x + 5000) / 10000);
}
