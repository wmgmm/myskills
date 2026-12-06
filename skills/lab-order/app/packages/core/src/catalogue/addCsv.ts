import { parse } from "csv-parse/sync";
import { z } from "zod";
import type { DB } from "./db.js";
import type { Supplier } from "../config.js";
import { upsertProduct, type ProductInput } from "./products.js";
import { parsePence } from "../money.js";
import { quantityOf } from "../units.js";
import { parseUkDate } from "../dates.js";
import { slug } from "../match.js";

const yesNo = z.string().optional().transform((v) => /^(y|yes|true|1)$/i.test((v ?? "").trim()));
const opt = z.string().optional().transform((v) => (v && v.trim() ? v.trim() : undefined));

const Row = z.object({
  supplier: z.string().min(1),
  product_code: z.string().min(1),
  name: z.string().min(1),
  brand: opt,
  item_key: opt,
  pack_size: z.string().min(1),
  unit: z.string().optional().default("each"),
  price_ex_vat: z.string().min(1),
  vat_code: z.string().optional().default("S"),
  stock: z.string().optional().default("unknown").transform((s) => (s.trim().toLowerCase() || "unknown")).pipe(z.enum(["in", "low", "out", "unknown"])),
  lead_time_days: z.string().optional().transform((v) => (v && v.trim() ? Number(v) : undefined)).pipe(z.number().int().min(0).optional()),
  hazardous: yesNo,
  hazard: opt,
  sds_url: opt,
  page_url: opt,
  seen_at: z.string().min(1),
  discontinued: yesNo,
});

export interface AddCsvResult {
  added: number;
  errors: { row: number; message: string }[];
}

export function onDomain(url: string, domain: string): boolean {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    const host = u.hostname.toLowerCase();
    const d = domain.toLowerCase().replace(/^www\./, "");
    return host === d || host.endsWith(`.${d}`);
  } catch { return false; }
}

/** "Pack of 10", "Each", "500 g", "2.5 L", "1 kg" */
export function unitLabel(packMilli: number, dim: string): string {
  const v = packMilli / 1000;
  if (dim === "count") return v === 1 ? "Each" : `Pack of ${v}`;
  if (dim === "length") return `${Number(v.toFixed(3))} m`;
  const [small, big] = dim === "volume" ? ["ml", "L"] : ["g", "kg"];
  return v >= 1000 ? `${Number((v / 1000).toFixed(3))} ${big}` : `${Number(v.toFixed(3))} ${small}`;
}

/** Validate each row against its supplier's config and load it. Bad rows are reported and skipped. */
export function parseProductsCsv(text: string, suppliers: Supplier[]): { products: ProductInput[]; errors: AddCsvResult["errors"] } {
  const recs: Record<string, string>[] = parse(text.replace(/^﻿/, ""), { columns: true, skip_empty_lines: true, trim: true });
  const byId = new Map(suppliers.map((s) => [s.id, s]));
  const products: ProductInput[] = [];
  const errors: AddCsvResult["errors"] = [];
  recs.forEach((rec, i) => {
    const row = i + 2;
    const r = Row.safeParse(rec);
    if (!r.success) {
      const iss = r.error.issues[0]!;
      errors.push({ row, message: `${iss.path.join(".")}: ${iss.message}` });
      return;
    }
    const d = r.data;
    const sup = byId.get(d.supplier);
    if (!sup) { errors.push({ row, message: `Unknown supplier "${d.supplier}"` }); return; }
    if (!new RegExp(sup.productCodePattern).test(d.product_code)) {
      errors.push({ row, message: `Product code "${d.product_code}" does not look like a ${sup.name} code` });
      return;
    }
    for (const [k, v] of [["page_url", d.page_url], ["sds_url", d.sds_url]] as const) {
      if (v && !onDomain(v, sup.domain)) { errors.push({ row, message: `${k} is not on ${sup.domain}` }); return; }
    }
    let pack, pricePence, seenAt;
    try { pack = quantityOf(d.pack_size, d.unit); } catch (e) { errors.push({ row, message: (e as Error).message }); return; }
    try { pricePence = parsePence(d.price_ex_vat); } catch (e) { errors.push({ row, message: (e as Error).message }); return; }
    try { seenAt = parseUkDate(d.seen_at); } catch (e) { errors.push({ row, message: (e as Error).message }); return; }
    products.push({
      supplierId: sup.id, productCode: d.product_code, name: d.name, brand: d.brand,
      itemKey: d.item_key ? slug(d.item_key) : undefined, pack, unitLabel: unitLabel(pack.milli, pack.dim),
      hazardClass: d.hazard, hazardous: d.hazardous, sdsUrl: d.sds_url, pageUrl: d.page_url, discontinued: d.discontinued,
      price: { pricePence, vatCode: d.vat_code.trim() || "S", stock: d.stock, leadTimeDays: d.lead_time_days ?? sup.defaultLeadTimeDays, seenAt, sourceUrl: d.page_url },
    });
  });
  return { products, errors };
}

export function addProductsCsv(db: DB, text: string, suppliers: Supplier[]): AddCsvResult {
  const { products, errors } = parseProductsCsv(text, suppliers);
  db.transaction(() => products.forEach((p) => upsertProduct(db, p)))();
  return { added: products.length, errors };
}
