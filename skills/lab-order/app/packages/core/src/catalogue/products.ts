import type { DB } from "./db.js";
import type { Supplier } from "../config.js";
import type { Quantity, Dim } from "../units.js";
import type { Pence } from "../money.js";
import type { IsoDate } from "../types.js";
import { daysBetween } from "../dates.js";

export type Stock = "in" | "low" | "out" | "unknown";

export interface PriceInput {
  pricePence: Pence;
  vatCode: string;
  stock: Stock;
  leadTimeDays?: number | undefined;
  seenAt: string; // ISO date or datetime
  sourceUrl?: string | undefined;
}

export interface ProductInput {
  supplierId: string;
  productCode: string;
  name: string;
  brand?: string | undefined;
  category?: string | undefined;
  itemKey?: string | undefined;
  pack: Quantity;
  unitLabel?: string | undefined;
  hazardClass?: string | undefined;
  hazardous?: boolean | undefined;
  sdsUrl?: string | undefined;
  imageUrl?: string | undefined;
  pageUrl?: string | undefined;
  discontinued?: boolean | undefined;
  price: PriceInput;
}

/** A product with its most recent price row. */
export interface Offer {
  productId: number;
  supplierId: string;
  productCode: string;
  name: string;
  brand?: string | undefined;
  category?: string | undefined;
  itemKey?: string | undefined;
  pack: Quantity;
  unitLabel?: string | undefined;
  hazardClass?: string | undefined;
  hazardous: boolean;
  sdsUrl?: string | undefined;
  imageUrl?: string | undefined;
  pageUrl?: string | undefined;
  discontinued: boolean;
  pricePence: Pence;
  vatCode: string;
  stock: Stock;
  leadTimeDays?: number | undefined;
  seenAt: string;
  sourceUrl?: string | undefined;
}

export function upsertSupplier(db: DB, s: Supplier, configPath?: string): void {
  db.prepare(`INSERT INTO suppliers (id, name, domain, config_path, login_required, contracted, delivery_json)
    VALUES (@id, @name, @domain, @configPath, @login, @contracted, @delivery)
    ON CONFLICT(id) DO UPDATE SET name=excluded.name, domain=excluded.domain, config_path=excluded.config_path,
      login_required=excluded.login_required, contracted=excluded.contracted, delivery_json=excluded.delivery_json`)
    .run({ id: s.id, name: s.name, domain: s.domain, configPath: configPath ?? null, login: s.loginRequired ? 1 : 0, contracted: s.contracted ? 1 : 0, delivery: JSON.stringify(s.delivery) });
}

export function syncSuppliers(db: DB, suppliers: Supplier[]): void {
  db.transaction(() => suppliers.forEach((s) => upsertSupplier(db, s)))();
}

const n = <T>(v: T | undefined): T | null => (v === undefined ? null : v);

/** Insert or update a product and always append a price row (keeps history). Returns product id. */
export function upsertProduct(db: DB, p: ProductInput): number {
  return db.transaction(() => {
    const existing = db.prepare("SELECT id FROM products WHERE supplier_id = ? AND product_code = ?").get(p.supplierId, p.productCode) as { id: number } | undefined;
    const row = {
      supplier_id: p.supplierId, product_code: p.productCode, name: p.name, brand: n(p.brand), category: n(p.category),
      item_key: n(p.itemKey), pack_milli: p.pack.milli, pack_dim: p.pack.dim, unit_label: n(p.unitLabel),
      hazard_class: n(p.hazardClass), hazardous: p.hazardous ? 1 : 0, sds_url: n(p.sdsUrl), image_url: n(p.imageUrl), page_url: n(p.pageUrl),
      discontinued: p.discontinued ? 1 : 0,
    };
    let id: number;
    if (existing) {
      id = existing.id;
      db.prepare(`UPDATE products SET name=@name, brand=COALESCE(@brand, brand), category=COALESCE(@category, category),
        item_key=COALESCE(@item_key, item_key), pack_milli=@pack_milli, pack_dim=@pack_dim, unit_label=COALESCE(@unit_label, unit_label),
        hazard_class=COALESCE(@hazard_class, hazard_class), hazardous=@hazardous, sds_url=COALESCE(@sds_url, sds_url), image_url=COALESCE(@image_url, image_url),
        page_url=COALESCE(@page_url, page_url), discontinued=@discontinued WHERE id=@id`).run({ ...row, id });
    } else {
      id = Number(db.prepare(`INSERT INTO products (supplier_id, product_code, name, brand, category, item_key, pack_milli, pack_dim,
        unit_label, hazard_class, hazardous, sds_url, image_url, page_url, discontinued)
        VALUES (@supplier_id, @product_code, @name, @brand, @category, @item_key, @pack_milli, @pack_dim,
        @unit_label, @hazard_class, @hazardous, @sds_url, @image_url, @page_url, @discontinued)`).run(row).lastInsertRowid);
    }
    db.prepare(`INSERT INTO prices (product_id, price_pence, vat_code, stock, lead_time_days, seen_at, source_url)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(id, p.price.pricePence, p.price.vatCode, p.price.stock, n(p.price.leadTimeDays), p.price.seenAt, n(p.price.sourceUrl ?? p.pageUrl));
    return id;
  })();
}

interface OfferRow {
  product_id: number; supplier_id: string; product_code: string; name: string; brand: string | null; category: string | null;
  item_key: string | null; pack_milli: number; pack_dim: Dim; unit_label: string | null; hazard_class: string | null;
  hazardous: number; sds_url: string | null; image_url: string | null; page_url: string | null; discontinued: number;
  price_pence: number; vat_code: string; stock: Stock; lead_time_days: number | null; seen_at: string; source_url: string | null;
}

const u = <T>(v: T | null): T | undefined => (v === null ? undefined : v);

function toOffer(r: OfferRow): Offer {
  return {
    productId: r.product_id, supplierId: r.supplier_id, productCode: r.product_code, name: r.name, brand: u(r.brand),
    category: u(r.category), itemKey: u(r.item_key), pack: { milli: r.pack_milli, dim: r.pack_dim }, unitLabel: u(r.unit_label),
    hazardClass: u(r.hazard_class), hazardous: r.hazardous === 1, sdsUrl: u(r.sds_url), imageUrl: u(r.image_url), pageUrl: u(r.page_url),
    discontinued: r.discontinued === 1, pricePence: r.price_pence, vatCode: r.vat_code, stock: r.stock,
    leadTimeDays: u(r.lead_time_days), seenAt: r.seen_at, sourceUrl: u(r.source_url),
  };
}

const OFFER_SQL = `
  SELECT p.id AS product_id, p.supplier_id, p.product_code, p.name, p.brand, p.category, p.item_key, p.pack_milli, p.pack_dim,
    p.unit_label, p.hazard_class, p.hazardous, p.sds_url, p.image_url, p.page_url, p.discontinued,
    pr.price_pence, pr.vat_code, pr.stock, pr.lead_time_days, pr.seen_at, pr.source_url
  FROM products p
  JOIN prices pr ON pr.id = (SELECT id FROM prices WHERE product_id = p.id ORDER BY seen_at DESC, id DESC LIMIT 1)`;

/** Every product with its latest price. */
export function allOffers(db: DB): Offer[] {
  return (db.prepare(`${OFFER_SQL} ORDER BY p.supplier_id, p.product_code`).all() as OfferRow[]).map(toOffer);
}

export function offerById(db: DB, productId: number): Offer | undefined {
  const r = db.prepare(`${OFFER_SQL} WHERE p.id = ?`).get(productId) as OfferRow | undefined;
  return r ? toOffer(r) : undefined;
}

export function priceHistory(db: DB, productId: number): { pricePence: Pence; seenAt: string }[] {
  return (db.prepare("SELECT price_pence, seen_at FROM prices WHERE product_id = ? ORDER BY seen_at, id").all(productId) as { price_pence: number; seen_at: string }[])
    .map((r) => ({ pricePence: r.price_pence, seenAt: r.seen_at }));
}

/** A price counts as fresh while it is under `days` old. */
export function isFresh(seenAt: string, today: IsoDate, days: number): boolean {
  return daysBetween(seenAt.slice(0, 10), today) < days;
}

export function logRun(db: DB, entry: { job: string; url?: string; action: string; result?: string; ts?: string }): void {
  db.prepare("INSERT INTO run_log (ts, job, url, action, result) VALUES (?, ?, ?, ?, ?)")
    .run(entry.ts ?? new Date().toISOString(), entry.job, entry.url ?? null, entry.action, entry.result ?? null);
}
