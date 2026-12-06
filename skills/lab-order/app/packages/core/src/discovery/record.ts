import type { DB } from "../catalogue/db.js";
import type { StoredList } from "../catalogue/lists.js";
import type { AppConfig } from "../config.js";
import { slug } from "../match.js";
import { formatGBP } from "../money.js";
import { applyResult } from "./apply.js";
import { previousPrices } from "./run.js";
import { validateReply } from "./validate.js";
import { PAGES_PER_JOB } from "./planLookups.js";
import type { DiscoveryJob, DiscoveryResult } from "./types.js";

/** Rebuild a lookup job from its id ("<list>:<line>:<supplier>"). */
export function jobFromId(list: StoredList, cfg: AppConfig, jobId: string): DiscoveryJob {
  const parts = jobId.split(":");
  const supplierId = parts.pop()!;
  const lineId = parts.pop()!;
  const line = list.lines.find((l) => l.id === lineId);
  const supplier = cfg.suppliers.find((s) => s.id === supplierId);
  if (parts.join(":") !== list.name || !line || !supplier) throw new Error(`"${jobId}" is not a lookup on list ${list.name}`);
  return { jobId, listId: list.id, lineId, description: line.description, qty: line.qty, itemKey: slug(line.description), supplierId, domain: supplier.domain, estPages: PAGES_PER_JOB };
}

/**
 * Save what a person or an assistant read off a supplier's website, through exactly the same
 * checks as the automatic browser (shape, on-site links, code shape, price sanity, plausibility).
 */
export function recordReply(db: DB, cfg: AppConfig, list: StoredList, jobId: string, raw: unknown, now: string): { result: DiscoveryResult; text: string } {
  const job = jobFromId(list, cfg, jobId);
  const supplier = cfg.suppliers.find((s) => s.id === job.supplierId)!;
  const result = validateReply({ ok: true, raw }, job, supplier, now, { previousPrices: previousPrices(db, supplier.id), sanity: cfg.rules.priceSanity });
  applyResult(db, job, result, now);
  const head = `${job.description} at ${supplier.name}: `;
  let text: string;
  if (result.status === "found") {
    text = head + `saved ${result.candidates.map((c) => `${c.product.productCode} ${c.product.name} ${formatGBP(c.product.price.pricePence)} (${c.match})`).join("; ")}`;
    if (result.warnings?.length) text += `. Note: ${result.warnings.join("; ")}`;
    if (result.rejected.length) text += `. Not trusted: ${result.rejected.map((r) => r.detail).join("; ")}`;
  } else if (result.status === "failed") {
    text = head + `NOT saved: ${result.reason}${result.rejected.length ? ` (${result.rejected.map((r) => r.detail).join("; ")})` : ""}`;
  } else text = head + result.status.replace("_", " ") + (result.note ? ` (${result.note})` : "");
  return { result, text };
}
