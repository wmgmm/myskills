import { parseQuantity, quantityOf, normaliseText } from "../units.js";
import { parseUkDate } from "../dates.js";
import type { ImportResult, LineItem } from "../types.js";

type Field = "description" | "quantity" | "unit" | "neededBy" | "budgetCode" | "department" | "notes";

const ALIASES: Record<Field, string[]> = {
  description: ["description", "item", "product", "name", "item description", "what"],
  quantity: ["quantity", "qty", "amount", "number", "no", "how many"],
  unit: ["unit", "units", "uom"],
  neededBy: ["needed by", "required by", "needed", "date needed", "due", "need by", "by"],
  budgetCode: ["budget code", "budget", "cost code", "code", "budget_code"],
  department: ["department", "dept", "subject"],
  notes: ["notes", "note", "comments", "comment"],
};

function headerKey(h: string): Field | undefined {
  const k = h.trim().toLowerCase().replace(/[_]+/g, " ").replace(/\s+/g, " ");
  for (const [field, names] of Object.entries(ALIASES) as [Field, string[]][]) {
    if (names.includes(k)) return field;
  }
  return undefined;
}

/**
 * Index of the heading row: the first of the top 20 rows that has both an item/description and a quantity
 * column (so a title row or blank rows above the table are skipped); else the first non-empty row; -1 if none.
 */
export function findHeaderRow(rows: string[][]): number {
  const top = rows.slice(0, 20);
  const both = top.findIndex((r) => { const m = r.map((c) => headerKey(c ?? "")); return m.includes("description") && m.includes("quantity"); });
  if (both >= 0) return both;
  return rows.findIndex((r) => r.some((c) => c && c.trim()));
}

/** Rows like "Total", "Total items", "Grand total", "Subtotal" are sums, not items. */
const TOTAL_ROW = /^(grand\s+|sub\s*-?\s*)?totals?\b/i;

/** Turn a header row + data rows (all strings) into LineItems. rowOffset = sheet row number of the header. */
export function rowsToLines(header: string[], rows: string[][], rowOffset = 1): ImportResult {
  const map = header.map(headerKey);
  const result: ImportResult = { lines: [], errors: [] };
  if (!map.includes("description")) {
    result.errors.push({ row: rowOffset, message: "No Description column found" });
    return result;
  }
  if (!map.includes("quantity")) {
    result.errors.push({ row: rowOffset, message: "No Quantity column found" });
    return result;
  }
  rows.forEach((cells, i) => {
    const row = rowOffset + 1 + i;
    const get = (f: Field) => {
      const idx = map.indexOf(f);
      return idx >= 0 ? (cells[idx] ?? "").trim() : "";
    };
    if (cells.every((c) => !c || !c.trim())) return; // blank row
    const description = get("description").replace(/\s+/g, " ");
    if (TOTAL_ROW.test(description)) return; // a totals row, not an item
    if (!description) { result.errors.push({ row, message: "Description is empty" }); return; }
    let qty;
    try {
      const q = get("quantity");
      const u = get("unit");
      qty = u ? quantityOf(q, u) : parseQuantity(q);
      if (qty.milli <= 0) throw new Error("zero");
    } catch {
      const raw = get("quantity");
      result.errors.push({ row, message: raw ? `Quantity "${raw}" is not a number` : "Quantity is blank" });
      return;
    }
    let neededBy: string | undefined;
    const nb = get("neededBy");
    if (nb) {
      try { neededBy = parseUkDate(nb); } catch { result.errors.push({ row, message: `Needed-by date "${nb}" is not a date` }); return; }
    }
    const line: LineItem = {
      id: String(result.lines.length + 1),
      description,
      normalisedDescription: normaliseText(description),
      qty,
      neededBy,
      budgetCode: get("budgetCode") || undefined,
      department: get("department") || undefined,
      notes: get("notes") || undefined,
    };
    result.lines.push(line);
  });
  return result;
}
