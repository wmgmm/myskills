import type { DB } from "../catalogue/db.js";
import { upsertProduct, logRun } from "../catalogue/products.js";
import type { DiscoveryJob, DiscoveryResult } from "./types.js";

/** Write one validated result to the catalogue in a single transaction. Rejects go to the review queue, never the catalogue. */
export function applyResult(db: DB, job: DiscoveryJob, result: DiscoveryResult, now: string): void {
  db.transaction(() => {
    if (result.status === "found") {
      for (const c of result.candidates) {
        const productId = upsertProduct(db, c.product);
        db.prepare(`INSERT INTO match_groups (group_key, product_id, confidence, confirmed) VALUES (?, ?, ?, 0)
          ON CONFLICT(group_key, product_id) DO UPDATE SET confidence = CASE WHEN match_groups.confirmed = 1 THEN match_groups.confidence ELSE excluded.confidence END`)
          .run(job.itemKey, productId, c.match);
      }
    }
    // a fresh answer replaces earlier untrusted ones for the same item at the same supplier
    db.prepare("UPDATE review_queue SET resolved = 1 WHERE item_key = ? AND supplier_id = ? AND resolved = 0").run(job.itemKey, job.supplierId);
    const ins = db.prepare(`INSERT INTO review_queue (created_at, list_id, line_no, supplier_id, item_key, reason, detail, raw_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const r of result.rejected) ins.run(now, job.listId, Number(job.lineId), job.supplierId, job.itemKey, r.reason, r.detail, JSON.stringify(r.raw ?? null).slice(0, 20000));
    db.prepare(`INSERT INTO lookups (item_key, supplier_id, status, checked_at, pages) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(item_key, supplier_id) DO UPDATE SET status = excluded.status, checked_at = excluded.checked_at, pages = excluded.pages`)
      .run(job.itemKey, job.supplierId, result.status, now, result.pages.length);
    for (const p of result.pages) logRun(db, { ts: now, job: job.jobId, url: p.url, action: "visit", result: p.kind });
    logRun(db, { ts: now, job: job.jobId, action: "job", result: result.status === "failed" ? `failed: ${result.reason}` : result.status });
  })();
}

export interface ReviewRow { id: number; createdAt: string; supplierId: string; itemKey: string; reason: string; detail: string; resolved: boolean }

export function reviewQueue(db: DB, openOnly = true): ReviewRow[] {
  return (db.prepare(`SELECT id, created_at, supplier_id, item_key, reason, detail, resolved FROM review_queue ${openOnly ? "WHERE resolved = 0" : ""} ORDER BY id`).all() as
    { id: number; created_at: string; supplier_id: string; item_key: string; reason: string; detail: string; resolved: number }[])
    .map((r) => ({ id: r.id, createdAt: r.created_at, supplierId: r.supplier_id, itemKey: r.item_key, reason: r.reason, detail: r.detail, resolved: r.resolved === 1 }));
}
