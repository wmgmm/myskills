import { importCsv } from "./csv.js";
import { rowsToLines } from "./rows.js";
import type { ImportResult } from "../types.js";

/**
 * Pasted text: either a tab-separated block with a header (copied from a spreadsheet),
 * or one item per line such as "30 x beaker 250ml", "beaker 250ml x 30", "30 beakers".
 * A line without a quantity means one.
 */
export function importPasted(text: string): ImportResult {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
  if (lines.length === 0) return { lines: [], errors: [{ row: 1, message: "Nothing pasted" }] };
  if (lines[0]!.includes("\t")) return importCsv(lines.join("\n"), "\t");
  const rows: string[][] = [];
  const errors: ImportResult["errors"] = [];
  const UNIT_AFTER = /^(ml|l|ltr|litres?|g|kg|mg|mm|cm|m|um|µm|%|vol|v|w|ohm|cl|mol|M)\b/i;
  lines.forEach((raw) => {
    const l = raw.trim().replace(/^[-*•]\s*/, "").replace(/\s+/g, " ");
    if (!l) return;
    let m = /^(\d+)\s*(?:x|×|\*)\s*(.+)$/i.exec(l);           // "30 x beaker 250 ml"
    if (m) { rows.push([m[2]!, m[1]!]); return; }
    m = /^(.+?)\s*(?:x|×|\*)\s*(\d+)$/i.exec(l);              // "beaker 250 ml x 30"
    if (m && !/\d\s*$/.test(m[1]!)) { rows.push([m[1]!, m[2]!]); return; }
    m = /^(\d+)\s+(.+)$/.exec(l);                               // "30 beakers", but not "250 ml beaker"
    if (m && !UNIT_AFTER.test(m[2]!)) { rows.push([m[2]!, m[1]!]); return; }
    rows.push([l, "1"]);                                         // no quantity given: one
  });
  const r = rowsToLines(["description", "quantity"], rows, 0);
  return { lines: r.lines, errors: [...errors, ...r.errors] };
}
