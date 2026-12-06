import type { DB } from "../catalogue/db.js";
import { allOffers, isFresh } from "../catalogue/products.js";
import type { StoredList } from "../catalogue/lists.js";
import type { AppConfig, Supplier } from "../config.js";
import { slug, itemKey as canonicalKey } from "../match.js";
import { candidatesFor, matchGroups } from "../plan.js";
import type { IsoDate } from "../types.js";
import type { DiscoveryJob } from "./types.js";

export const PAGES_PER_JOB = 4; // 1 search + up to 3 product pages

/** Suppliers that can be browsed: real ones (not the *.example samples) unless named. */
export function browsableSuppliers(cfg: AppConfig, ids?: string[]): Supplier[] {
  if (ids && ids.length) {
    const unknown = ids.filter((id) => !cfg.suppliers.some((s) => s.id === id));
    if (unknown.length) throw new Error(`Unknown supplier: ${unknown.join(", ")}`);
    return cfg.suppliers.filter((s) => ids.includes(s.id));
  }
  return cfg.suppliers.filter((s) => !s.domain.endsWith(".example") && s.browser !== "manual");
}

export interface LookupPlan {
  jobs: DiscoveryJob[];
  skippedFresh: number;
  capped: number;
  /** lookups already tried today that ended blocked, needing sign-in, or not saved: not offered again (use refresh to retry) */
  triedToday: number;
  /** suppliers that blocked the browser or wanted a sign-in today: their remaining lookups are skipped for the day */
  blockedSites: { supplierId: string; status: string }[];
  estPages: number;
}

export function planLookups(db: DB, cfg: AppConfig, list: StoredList, today: IsoDate, suppliers: Supplier[], opts: { refresh?: boolean; skipGaveUpToday?: boolean } = {}): LookupPlan {
  const offers = allOffers(db);
  const groups = matchGroups(db);
  const lookups = new Map<string, { status: string; checkedAt: string }>();
  for (const r of db.prepare("SELECT item_key, supplier_id, status, checked_at FROM lookups").all() as { item_key: string; supplier_id: string; status: string; checked_at: string }[]) {
    const k = `${canonicalKey(r.item_key)}|${r.supplier_id}`;
    const prev = lookups.get(k);
    if (!prev || prev.checkedAt < r.checked_at) lookups.set(k, { status: r.status, checkedAt: r.checked_at });
  }
  const GAVE_UP = new Set(["blocked", "login_required", "failed"]);
  const isToday = (iso: string) => iso.slice(0, 10) === today;
  const blockedSites: LookupPlan["blockedSites"] = [];
  const skipGaveUp = !!opts.skipGaveUpToday && !opts.refresh;
  if (skipGaveUp) {
    for (const s of suppliers) {
      const row = db.prepare("SELECT status FROM lookups WHERE supplier_id = ? AND status IN ('blocked','login_required') AND substr(checked_at, 1, 10) = ? ORDER BY checked_at DESC LIMIT 1").get(s.id, today) as { status: string } | undefined;
      if (row) blockedSites.push({ supplierId: s.id, status: row.status });
    }
  }
  const skipSite = new Set(blockedSites.map((b) => b.supplierId));
  const jobs: DiscoveryJob[] = [];
  const seen = new Set<string>();
  let skippedFresh = 0, capped = 0, estPages = 0, triedToday = 0;
  // item by item (every supplier for one line, then the next), so progress reads naturally and a cap cuts whole items
  for (const line of list.lines) {
    for (const s of suppliers) {
      if (skipSite.has(s.id)) continue;
      const itemKey = slug(line.description); // stored form; compared canonically
      const key = `${canonicalKey(itemKey)}|${s.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const lk = lookups.get(key);
      const freshLookup = lk && (lk.status === "found" || lk.status === "not_found") && isFresh(lk.checkedAt, today, cfg.rules.freshDays);
      const freshOffer = candidatesFor(line, offers, groups, new Set([s.id])).some((c) => isFresh(c.seenAt, today, cfg.rules.freshDays));
      if (!opts.refresh && (freshLookup || freshOffer)) { skippedFresh++; continue; }
      if (skipGaveUp && lk && GAVE_UP.has(lk.status) && isToday(lk.checkedAt)) { triedToday++; continue; }
      if (estPages + PAGES_PER_JOB > cfg.rules.pageCap) { capped++; continue; }
      estPages += PAGES_PER_JOB;
      jobs.push({ jobId: `${list.name}:${line.id}:${s.id}`, listId: list.id, lineId: line.id, description: line.description, qty: line.qty, itemKey, supplierId: s.id, domain: s.domain, estPages: PAGES_PER_JOB });
    }
  }
  return { jobs, skippedFresh, capped, estPages, triedToday, blockedSites };
}

/** Rough minutes for a run: about 40 s of browsing per lookup plus the polite delay. */
export function minutesFor(jobs: number, delaySeconds: number): number {
  return Math.max(1, Math.round((jobs * (40 + delaySeconds)) / 60));
}
