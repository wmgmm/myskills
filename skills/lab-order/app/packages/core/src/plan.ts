import type { DB } from "./catalogue/db.js";
import { allOffers, type Offer } from "./catalogue/products.js";
import { getList, type StoredList } from "./catalogue/lists.js";
import type { AppConfig } from "./config.js";
import { matchQuality, slug, itemKey } from "./match.js";
import { selectOrder, type Candidate, type LastOrder, type SelectInput, type SelectResult } from "./rules/index.js";
import type { IsoDate, LineItem } from "./types.js";
import { decisionsForRules } from "./decisions.js";

export interface OrderPlan {
  list: StoredList;
  input: SelectInput;
  result: SelectResult;
}

export function offerToCandidate(o: Offer, match: Candidate["match"]): Candidate {
  return {
    productId: o.productId, supplierId: o.supplierId, code: o.productCode, name: o.name, brand: o.brand, pack: o.pack,
    unitLabel: o.unitLabel ?? "", pricePence: o.pricePence, vatCode: o.vatCode, stock: o.stock, leadTimeDays: o.leadTimeDays,
    hazardous: o.hazardous, hazardClass: o.hazardClass, sdsUrl: o.sdsUrl, imageUrl: o.imageUrl, discontinued: o.discontinued, match,
    seenAt: o.seenAt, sourceUrl: o.sourceUrl ?? o.pageUrl,
  };
}

const RANK = { same: 0, check: 1, unsure: 2 } as const;

export interface GroupMember { confidence: Candidate["match"]; confirmed: boolean }

/** Match-group rows per group key: products found for an item (by the browser agent or confirmed by the technician). */
export function matchGroups(db: DB): Map<string, Map<number, GroupMember>> {
  const out = new Map<string, Map<number, GroupMember>>();
  for (const r of db.prepare("SELECT group_key, product_id, confidence, confirmed FROM match_groups").all() as { group_key: string; product_id: number; confidence: Candidate["match"]; confirmed: number }[]) {
    const key = itemKey(r.group_key);
    const m = out.get(key) ?? new Map<number, GroupMember>();
    const prev = m.get(r.product_id);
    // merging old keys: a confirmation anywhere wins, then the surer confidence
    if (!prev || (r.confirmed && !prev.confirmed) || (!prev.confirmed && RANK[r.confidence] < RANK[prev.confidence])) m.set(r.product_id, { confidence: r.confidence, confirmed: r.confirmed === 1 });
    out.set(key, m);
  }
  return out;
}

export function candidatesFor(line: LineItem, offers: Offer[], groups: Map<string, Map<number, GroupMember>>, supplierIds: Set<string>): Candidate[] {
  const group = groups.get(itemKey(line.description));
  const confirmed = new Set([...(group?.entries() ?? [])].filter(([, g]) => g.confirmed).map(([id]) => id));
  const out: Candidate[] = [];
  for (const o of offers) {
    if (!supplierIds.has(o.supplierId)) continue;
    let q = matchQuality(line, o, confirmed);
    const g = group?.get(o.productId);
    if (g && !g.confirmed && (!q || RANK[g.confidence] < RANK[q])) q = g.confidence;
    if (q) out.push(offerToCandidate(o, q));
  }
  return out;
}

/** What was last paid per item, from earlier exported lists (not this one). */
export function lastOrders(db: DB, excludeListId?: number): Map<string, LastOrder> {
  const rows = db.prepare(`
    SELECT ll.description, o.supplier_id, ll.chosen_price_pence, p.pack_milli, p.pack_dim, o.created_at
    FROM list_lines ll
    JOIN orders o ON o.id = ll.order_id
    JOIN products p ON p.id = ll.chosen_product_id
    WHERE o.status != 'planned' AND ll.chosen_price_pence IS NOT NULL AND ll.list_id != ?
    ORDER BY o.created_at ASC, o.id ASC`).all(excludeListId ?? -1) as
    { description: string; supplier_id: string; chosen_price_pence: number; pack_milli: number; pack_dim: "count" | "volume" | "mass" | "length"; created_at: string }[];
  const out = new Map<string, LastOrder>();
  for (const r of rows) {
    out.set(itemKey(r.description), { supplierId: r.supplier_id, pricePence: r.chosen_price_pence, pack: { milli: r.pack_milli, dim: r.pack_dim }, date: r.created_at.slice(0, 10) });
  }
  return out;
}

const LOOKUP_TEXT: Record<string, string> = {
  not_found: "not found on their website",
  failed: "price found but could not be trusted, see lab review",
  blocked: "the website blocked the browser",
  login_required: "the website needs you to sign in",
};

/** Per line: suppliers whose lookup came back without usable prices, in plain words. */
export function lookupNotes(db: DB, cfg: AppConfig, list: StoredList): Map<string, string> {
  const name = new Map(cfg.suppliers.map((s) => [s.id, s.name]));
  const rows = db.prepare("SELECT item_key, supplier_id, status FROM lookups WHERE status IN ('not_found','failed','blocked','login_required')").all() as { item_key: string; supplier_id: string; status: string }[];
  const out = new Map<string, string>();
  for (const line of list.lines) {
    const key = itemKey(line.description);
    const notes = rows.filter((r) => itemKey(r.item_key) === key).map((r) => `${name.get(r.supplier_id) ?? r.supplier_id}: ${LOOKUP_TEXT[r.status]}`);
    if (notes.length) out.set(line.id, notes.join("; "));
  }
  return out;
}

export function buildSelectInput(db: DB, cfg: AppConfig, list: StoredList, today: IsoDate): SelectInput {
  const offers = allOffers(db);
  const groups = matchGroups(db);
  const supplierIds = new Set(cfg.suppliers.map((s) => s.id));
  const dec = decisionsForRules(db, list.id);
  return {
    lines: list.lines,
    candidatesByLine: new Map(list.lines.map((l) => [l.id, candidatesFor(l, offers, groups, supplierIds)])),
    suppliers: cfg.suppliers.map((s) => ({ id: s.id, name: s.name, contracted: s.contracted, delivery: s.delivery, shows: s.shows })),
    lastOrders: lastOrders(db, list.id),
    restricted: cfg.restricted,
    budgetCodes: cfg.budgetCodes.map((b) => b.code),
    vatRatesBp: Object.fromEntries(Object.entries(cfg.layout.vatCodes).map(([k, v]) => [k, Math.round(v * 100)])),
    defaultVatCode: cfg.layout.defaultVatCode,
    today,
    lookupNotes: lookupNotes(db, cfg, list),
    decisions: dec.perLine,
    ignoreFreeDelivery: dec.ignoreFreeDelivery,
  };
}

export class NotFoundError extends Error {}

export function planOrder(db: DB, cfg: AppConfig, listName: string, today: IsoDate): OrderPlan {
  const list = getList(db, listName);
  if (!list) throw new NotFoundError(`No list called "${listName}"`);
  const input = buildSelectInput(db, cfg, list, today);
  return { list, input, result: selectOrder(input, cfg.rules) };
}

/** Record an exported sheet: one order per supplier (status "sheet ready") and the chosen product per Ready line. */
export function recordExport(db: DB, plan: OrderPlan, now = new Date().toISOString()): void {
  db.transaction(() => {
    const listId = plan.list.id;
    db.prepare("UPDATE list_lines SET chosen_product_id = NULL, chosen_packs = NULL, chosen_price_pence = NULL, order_id = NULL WHERE list_id = ?").run(listId);
    db.prepare("DELETE FROM orders WHERE list_id = ? AND status IN ('planned', 'sheet ready')").run(listId);
    const orderIds = new Map<string, number>();
    for (const t of plan.result.supplierTotals) {
      const id = db.prepare(`INSERT INTO orders (list_id, supplier_id, status, goods_pence, delivery_pence, surcharge_pence, vat_pence, total_pence, created_at)
        VALUES (?, ?, 'sheet ready', ?, ?, ?, ?, ?, ?)`).run(listId, t.supplierId, t.goodsPence, t.deliveryPence, t.surchargePence, t.vatPence, t.totalPence, now).lastInsertRowid;
      orderIds.set(t.supplierId, Number(id));
    }
    const upd = db.prepare("UPDATE list_lines SET chosen_product_id = ?, chosen_packs = ?, chosen_price_pence = ?, order_id = ? WHERE list_id = ? AND line_no = ?");
    for (const p of plan.result.picks) {
      if (p.status !== "ready" || !p.chosen) continue;
      upd.run(p.chosen.productId, p.chosen.packs, p.chosen.pricePence, orderIds.get(p.chosen.supplierId) ?? null, listId, Number(p.lineId));
    }
  })();
}
