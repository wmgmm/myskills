import ExcelJS from "exceljs";
import { parse } from "csv-parse/sync";
import type { DB } from "./db.js";
import type { RuleConfig, Supplier } from "../config.js";
import { upsertProduct, type ProductInput } from "./products.js";
import { unitLabel } from "./addCsv.js";
import { parsePence } from "../money.js";
import { parseQuantity, quantityOf, normaliseText, type Quantity } from "../units.js";
import { outsideSanity } from "../discovery/validate.js";

export interface PriceListResult { added: number; skipped: { row: number; message: string }[] }

const DEFAULT_COLUMNS = { code: "code", name: "description", price: "price" };

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("result" in v) return cellText(v.result as ExcelJS.CellValue);
    if ("text" in v) return String(v.text);
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    return "";
  }
  return String(v);
}

/** Read a CSV or XLSX price list into rows keyed by lower-cased header. */
export async function readPriceListFile(data: Buffer, fileName: string, sheet?: string): Promise<{ rows: Record<string, string>[]; headerRow: number }> {
  if (/\.xlsx$/i.test(fileName)) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(data as unknown as ArrayBuffer);
    const ws = sheet ? wb.getWorksheet(sheet) : wb.worksheets[0];
    if (!ws) throw new Error(sheet ? `No sheet called "${sheet}"` : "The workbook has no sheets");
    const all: string[][] = [];
    ws.eachRow({ includeEmpty: true }, (row) => { all[row.number - 1] = (row.values as ExcelJS.CellValue[]).slice(1).map(cellText); });
    const h = all.findIndex((r) => r && r.filter((c) => c && c.trim()).length >= 2);
    if (h < 0) return { rows: [], headerRow: 1 };
    const head = all[h]!.map((c) => c.trim().toLowerCase());
    return { headerRow: h + 1, rows: all.slice(h + 1).map((r) => Object.fromEntries(head.map((k, i) => [k, (r?.[i] ?? "").trim()]))) };
  }
  const recs: Record<string, string>[] = parse(data.toString("utf8").replace(/^﻿/, ""), { columns: (h: string[]) => h.map((x) => x.trim().toLowerCase()), skip_empty_lines: true, trim: true, relax_column_count: true });
  return { rows: recs, headerRow: 1 };
}

/** Pack size from a pack column or the description: "500 g", "2.5L", "pack of 10". */
export function packFrom(packText: string, unitText: string, name: string): Quantity {
  const t = `${packText} ${unitText}`.trim();
  if (t) { try { return unitText ? quantityOf(packText, unitText) : parseQuantity(packText); } catch { /* fall through */ } }
  const n = normaliseText(name);
  const size = /(\d*\.?\d+) (ml|g)\b/.exec(n);
  if (size) return quantityOf(size[1]!, size[2]!);
  const packOf = /pack of (\d+)/.exec(n);
  if (packOf) return quantityOf(packOf[1]!);
  return quantityOf(1);
}

/** Load a supplier's price list into the catalogue. Same code and price checks as browsing; bad rows are skipped. */
export function importPriceList(db: DB, supplier: Supplier, rows: Record<string, string>[], opts: { validOn: string; headerRow?: number; sanity?: RuleConfig["priceSanity"] }): PriceListResult {
  const cols = { ...DEFAULT_COLUMNS, ...(supplier.priceList?.columns ?? {}) };
  const lc = (s: string | undefined) => (s ?? "").toLowerCase();
  const re = new RegExp(supplier.productCodePattern);
  const products: ProductInput[] = [];
  const skipped: PriceListResult["skipped"] = [];
  rows.forEach((r, i) => {
    const row = (opts.headerRow ?? 1) + 1 + i;
    const code = (r[lc(cols.code)] ?? "").trim(), name = (r[lc(cols.name)] ?? "").trim(), priceText = (r[lc(cols.price)] ?? "").trim();
    if (!code && !name && !priceText) return;
    if (!re.test(code)) { skipped.push({ row, message: `code "${code}" doesn't look like a ${supplier.name} code` }); return; }
    if (!name) { skipped.push({ row, message: "no description" }); return; }
    let pricePence: number;
    try { pricePence = parsePence(priceText); } catch { skipped.push({ row, message: `price "${priceText}" is not a number` }); return; }
    if (supplier.priceList?.priceIncludesVat) pricePence = Math.round(pricePence / 1.2);
    const pack = packFrom(r[lc(cols.pack)] ?? "", r[lc(cols.unit)] ?? "", name);
    if (opts.sanity) { const why = outsideSanity(pricePence, pack, opts.sanity); if (why) { skipped.push({ row, message: `${code}: ${why}` }); return; } }
    products.push({ supplierId: supplier.id, productCode: code, name, pack, unitLabel: unitLabel(pack.milli, pack.dim),
      price: { pricePence, vatCode: "S", stock: "unknown", seenAt: opts.validOn, sourceUrl: undefined } });
  });
  db.transaction(() => products.forEach((p) => upsertProduct(db, p)))();
  return { added: products.length, skipped };
}
