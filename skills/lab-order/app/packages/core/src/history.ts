import type { DB } from "./catalogue/db.js";
import { itemKey } from "./match.js";
import { matchGroups, lastOrders } from "./plan.js";
import { formatQuantity, type Quantity } from "./units.js";

/** Something the technician has listed before, for the "Order again" ticks on the start page. */
export interface UsualItem {
  key: string;
  description: string;
  qty: Quantity;
  /** the line as it would be typed, e.g. "2 x Citric acid 500 g" */
  line: string;
  timesListed: number;
  lastListed: string;
  /** cheapest price already found for it, if any */
  cheapest?: { supplierId: string; pricePence: number; seenAt: string } | undefined;
  lastOrdered?: { supplierId: string; date: string } | undefined;
}

export function lineText(description: string, qty: Quantity): string {
  // the size is in the description; only a count of packs or items goes in front
  if (qty.dim !== "count" || qty.milli === 1000) return description;
  return `${formatQuantity(qty)} x ${description}`;
}

/** Items from earlier lists, most often listed first, then most recent. */
export function usualItems(db: DB, limit = 40): UsualItem[] {
  const rows = db.prepare(`
    SELECT ll.description, ll.qty_milli, ll.qty_dim, l.updated_at
    FROM list_lines ll JOIN lists l ON l.id = ll.list_id
    ORDER BY l.updated_at DESC, ll.line_no ASC`).all() as { description: string; qty_milli: number; qty_dim: Quantity["dim"]; updated_at: string }[];
  const byKey = new Map<string, UsualItem>();
  for (const r of rows) {
    const key = itemKey(r.description);
    if (!key) continue;
    const prev = byKey.get(key);
    if (prev) { prev.timesListed++; continue; }
    const qty = { milli: r.qty_milli, dim: r.qty_dim };
    byKey.set(key, { key, description: r.description, qty, line: lineText(r.description, qty), timesListed: 1, lastListed: r.updated_at.slice(0, 10) });
  }
  const groups = matchGroups(db);
  const orders = lastOrders(db);
  const latest = db.prepare(`
    SELECT p.supplier_id AS supplierId, pr.price_pence AS pricePence, pr.seen_at AS seenAt
    FROM prices pr JOIN products p ON p.id = pr.product_id
    WHERE pr.product_id = ? ORDER BY pr.seen_at DESC, pr.id DESC LIMIT 1`);
  for (const it of byKey.values()) {
    for (const id of groups.get(it.key)?.keys() ?? []) {
      const p = latest.get(id) as { supplierId: string; pricePence: number; seenAt: string } | undefined;
      if (p && (!it.cheapest || p.pricePence < it.cheapest.pricePence)) it.cheapest = p;
    }
    const o = orders.get(it.key);
    if (o) it.lastOrdered = { supplierId: o.supplierId, date: o.date };
  }
  return [...byKey.values()]
    .sort((a, b) => b.timesListed - a.timesListed || (a.lastListed < b.lastListed ? 1 : a.lastListed > b.lastListed ? -1 : 0))
    .slice(0, limit);
}
