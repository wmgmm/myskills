import { readFileSync } from "node:fs";
import { extname } from "node:path";
import { importCsv } from "./csv.js";
import { importXlsx } from "./xlsx.js";
import { importPasted } from "./pasted.js";
import type { ImportResult } from "../types.js";

export { importCsv, importXlsx, importPasted };

export async function importFile(path: string): Promise<ImportResult> {
  const ext = extname(path).toLowerCase();
  if (ext === ".xlsx") return importXlsx(readFileSync(path));
  const text = readFileSync(path, "utf8");
  if (ext === ".csv" || ext === ".tsv") return importCsv(text);
  return importPasted(text);
}
