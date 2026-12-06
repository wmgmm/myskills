import type { DB } from "../catalogue/db.js";
import type { AppConfig } from "../config.js";
import { fillPrompt } from "./prompt.js";
import { validateReply } from "./validate.js";
import { applyResult } from "./apply.js";
import type { BrowserAgent, DiscoveryJob } from "./types.js";

/** done = lookups finished; reported when a lookup starts (done = i) and when it finishes (done = i + 1) */
export interface RunProgress { done: number; total: number; supplierName: string; job: DiscoveryJob; phase: "start" | "end" }

export interface RunSummary {
  calls: number;
  found: number;
  notFound: number;
  loginRequired: number;
  blocked: number;
  blockedSuppliers: { supplierId: string; note?: string | undefined }[];
  failed: number;
  pages: number;
  skippedLogin: number;
  stoppedAtCap: number;
  stopped: boolean;
  saved: number;
  retries: number;
  /** suppliers skipped after too many failures in a row */
  stoppedSuppliers: string[];
  /** the browser could not be reached at all */
  unavailable: string | null;
}

export interface RunOptions {
  db: DB;
  cfg: AppConfig;
  jobs: DiscoveryJob[];
  agent: BrowserAgent;
  template: string;
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>;
  now?: () => string;
  signal?: AbortSignal;
  onProgress?: (p: RunProgress) => void;
}

export function abortableSleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted || ms <= 0) return resolve();
    const t = setTimeout(done, ms);
    function done() { clearTimeout(t); signal.removeEventListener("abort", done); resolve(); }
    signal.addEventListener("abort", done, { once: true });
  });
}

export function previousPrices(db: DB, supplierId: string): Map<string, { pricePence: number; packMilli: number }> {
  const rows = db.prepare(`SELECT p.product_code, pr.price_pence, p.pack_milli FROM products p
    JOIN prices pr ON pr.id = (SELECT id FROM prices WHERE product_id = p.id ORDER BY seen_at DESC, id DESC LIMIT 1)
    WHERE p.supplier_id = ?`).all(supplierId) as { product_code: string; price_pence: number; pack_milli: number }[];
  return new Map(rows.map((r) => [r.product_code, { pricePence: r.price_pence, packMilli: r.pack_milli }]));
}

/** Visit suppliers one job at a time, politely, within the page cap. Each result is validated then saved. */
export async function runDiscovery(o: RunOptions): Promise<RunSummary> {
  const sleep = o.sleep ?? abortableSleep;
  const now = o.now ?? (() => new Date().toISOString());
  const signal = o.signal ?? new AbortController().signal;
  const sup = new Map(o.cfg.suppliers.map((s) => [s.id, s]));
  const s: RunSummary = { calls: 0, found: 0, notFound: 0, loginRequired: 0, blocked: 0, blockedSuppliers: [], failed: 0, pages: 0, skippedLogin: 0, stoppedAtCap: 0, stopped: false, saved: 0, retries: 0, stoppedSuppliers: [], unavailable: null };
  const streak = new Map<string, number>();
  const maxRetries = o.cfg.rules.maxRetries ?? 1;
  const failLimit = o.cfg.rules.supplierFailureLimit ?? 3;
  const loginBlocked = new Set<string>();
  const lastCallAt = new Map<string, boolean>();
  const delayMs = o.cfg.rules.supplierDelaySeconds * 1000;

  for (let i = 0; i < o.jobs.length; i++) {
    const job = o.jobs[i]!;
    if (signal.aborted) { s.stopped = true; break; }
    const supplier = sup.get(job.supplierId);
    if (!supplier) throw new Error(`Unknown supplier ${job.supplierId}`);
    if (loginBlocked.has(job.supplierId) || s.stoppedSuppliers.includes(job.supplierId)) { s.skippedLogin++; continue; }
    if (supplier.browser === "manual") { s.skippedLogin++; continue; }
    if (s.pages + job.estPages > o.cfg.rules.pageCap) { s.stoppedAtCap = o.jobs.length - i; break; }
    if (lastCallAt.has(job.supplierId)) {
      await sleep(delayMs, signal);
      if (signal.aborted) { s.stopped = true; break; }
    }
    o.onProgress?.({ done: i, total: o.jobs.length, supplierName: supplier.name, job, phase: "start" });
    const prompt = fillPrompt(o.template, job, supplier, o.cfg.rules.supplierDelaySeconds);
    s.calls++;
    lastCallAt.set(job.supplierId, true);
    let reply = await o.agent.discover(job, { prompt, signal });
    for (let attempt = 0; attempt < maxRetries && !reply.ok && ["timeout", "crashed", "bad_json"].includes(reply.error); attempt++) {
      if (s.pages + job.estPages > o.cfg.rules.pageCap) break;
      await sleep(delayMs, signal);
      if (signal.aborted) break;
      s.retries++; s.calls++;
      reply = await o.agent.discover(job, { prompt, signal });
    }
    if (!reply.ok && reply.error === "aborted") { s.stopped = true; break; }
    if (!reply.ok && reply.error === "unavailable") { s.unavailable = reply.detail; s.failed++; break; }
    const result = validateReply(reply, job, supplier, now(), { previousPrices: previousPrices(o.db, supplier.id), sanity: o.cfg.rules.priceSanity });
    applyResult(o.db, job, result, now());
    s.saved++;
    o.onProgress?.({ done: i + 1, total: o.jobs.length, supplierName: supplier.name, job, phase: "end" });
    s.pages += result.pages.length;
    if (result.status === "found") s.found++;
    else if (result.status === "not_found") s.notFound++;
    else if (result.status === "login_required") { s.loginRequired++; loginBlocked.add(job.supplierId); }
    else if (result.status === "blocked") { s.blocked++; loginBlocked.add(job.supplierId); s.blockedSuppliers.push({ supplierId: job.supplierId, note: result.note }); }
    else s.failed++;
    if (result.status === "failed") {
      const n = (streak.get(job.supplierId) ?? 0) + 1;
      streak.set(job.supplierId, n);
      if (n >= failLimit && !s.stoppedSuppliers.includes(job.supplierId)) s.stoppedSuppliers.push(job.supplierId);
    } else streak.set(job.supplierId, 0);
  }
  return s;
}
