import { parse } from "csv-parse/sync";
import { rowsToLines, findHeaderRow } from "./rows.js";
import type { ImportResult } from "../types.js";

export function importCsv(text: string, delimiter?: string): ImportResult {
  const clean = text.replace(/^﻿/, "");
  const delim = delimiter ?? (clean.split(/\r?\n/, 1)[0]!.includes("\t") ? "\t" : ",");
  const records: string[][] = parse(clean, { delimiter: delim, relax_column_count: true, skip_empty_lines: true, trim: true });
  if (records.length === 0) return { lines: [], errors: [{ row: 1, message: "The file is empty" }] };
  const h = Math.max(0, findHeaderRow(records));
  return rowsToLines(records[h]!, records.slice(h + 1), h + 1);
}
