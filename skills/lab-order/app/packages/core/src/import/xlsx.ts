import ExcelJS from "exceljs";
import { rowsToLines, findHeaderRow } from "./rows.js";
import { packCountIn } from "../match.js";
import type { ImportResult } from "../types.js";

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) {
    // Excel dates are stored as UTC midnight
    return v.toISOString().slice(0, 10);
  }
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("result" in v) return cellText(v.result as ExcelJS.CellValue);
    if ("text" in v) return String(v.text);
    return "";
  }
  return String(v);
}

function sheetRows(ws: ExcelJS.Worksheet): string[][] {
  const all: string[][] = [];
  ws.eachRow({ includeEmpty: true }, (row) => {
    const vals = (row.values as ExcelJS.CellValue[]).slice(1);
    all[row.number - 1] = vals.map(cellText);
  });
  for (let i = 0; i < all.length; i++) all[i] ??= [];
  return all;
}

/** Heading row of a comparison form: an item column plus "supplier 1" style columns (see export/form.ts). */
function formHeader(rows: string[][]): { row: number; item: number; qty: number } | undefined {
  for (let i = 0; i < Math.min(rows.length, 20); i++) {
    const h = (rows[i] ?? []).map((c) => (c ?? "").trim().toLowerCase().replace(/\s+/g, " "));
    const item = h.findIndex((c) => /^(equipment|item|items|description|product|name|item description)$/.test(c));
    if (item >= 0 && h.some((c) => /^supplier \d+ price$/.test(c))) return { row: i, item, qty: h.findIndex((c) => /^(quantity|qty)$/.test(c)) };
  }
  return undefined;
}

/**
 * Every sheet that has a heading row with an item/description and a quantity column is read, in tab order
 * (a list split into Chemistry / Biology tabs is one order). Sheets without such a heading are ignored.
 */
export async function importXlsx(data: Buffer | ArrayBuffer): Promise<ImportResult> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data as ArrayBuffer);
  if (!wb.worksheets.length) return { lines: [], errors: [{ row: 1, message: "The workbook has no sheets" }] };
  const results: { name: string; r: ImportResult }[] = [];
  for (const ws of wb.worksheets) {
    const all = sheetRows(ws);
    const form = formHeader(all);
    if (form) {
      // a comparison form (supplier 1 / code / price columns): every row with an item is a line; a blank quantity means one.
      // A row that is itself a pack ("… Pack of 10") is counted in single items (10), so a supplier's singles or packs of 5 compare fairly.
      const rows = all.slice(form.row + 1).map((r) => {
        const item = (r[form.item] ?? "").trim(), q = (form.qty >= 0 ? r[form.qty] ?? "" : "").trim() || "1";
        return [item, item ? (/^\d+$/.test(q) ? String(Number(q) * packCountIn(item)) : q) : ""];
      });
      results.push({ name: ws.name, r: rowsToLines(["description", "quantity"], rows, form.row + 1) });
      continue;
    }
    const h = findHeaderRow(all);
    if (h < 0) continue;
    const r = rowsToLines(all[h]!, all.slice(h + 1), h + 1);
    results.push({ name: ws.name, r });
  }
  const usable = results.filter((x) => x.r.lines.length || !x.r.errors.some((e) => /No (Description|Quantity) column/.test(e.message)));
  if (!usable.length) return results[0]?.r ?? { lines: [], errors: [{ row: 1, message: "The sheet is empty" }] };
  if (usable.length === 1) return usable[0]!.r;
  const out: ImportResult = { lines: [], errors: [] };
  for (const { name, r } of usable) {
    for (const l of r.lines) out.lines.push({ ...l, id: String(out.lines.length + 1) });
    for (const e of r.errors) out.errors.push({ ...e, message: `${name} tab: ${e.message}` });
  }
  return out;
}
