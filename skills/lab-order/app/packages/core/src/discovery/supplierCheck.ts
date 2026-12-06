import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import type { AppConfig, Supplier } from "../config.js";
import { quantityOf } from "../units.js";
import { slug } from "../match.js";
import { fillPrompt } from "./prompt.js";
import { validateReply } from "./validate.js";
import type { BrowserAgent, DiscoveryJob } from "./types.js";

export interface CheckLine { ok: boolean | "warn"; text: string }

/** Checks before trusting a new supplier config. Nothing is written to the catalogue. */
export async function checkSupplier(cfg: AppConfig, supplier: Supplier, opts: { item: string; template: string; agent?: BrowserAgent; now?: string }): Promise<CheckLine[]> {
  const out: CheckLine[] = [];
  const job: DiscoveryJob = { jobId: `check:${supplier.id}`, listId: 0, lineId: "0", description: opts.item, qty: quantityOf(1), itemKey: slug(opts.item), supplierId: supplier.id, domain: supplier.domain, estPages: 4 };
  const prompt = fillPrompt(opts.template, job, supplier, cfg.rules.supplierDelaySeconds);
  const url = /Search by opening this address: (\S+)/.exec(prompt)?.[1] ?? "";
  out.push({ ok: url.includes(supplier.domain), text: `Search address for "${opts.item}": ${url}` });
  const re = new RegExp(supplier.productCodePattern);
  if (supplier.observedCodes.length < 5) out.push({ ok: "warn", text: `Only ${supplier.observedCodes.length} observed codes; collect at least 5 (include a size variant and a branded item)` });
  else out.push({ ok: supplier.observedCodes.every((c) => re.test(c)), text: `${supplier.observedCodes.length} observed codes match the code pattern` });
  const file = join(cfg.root, "suppliers", `${supplier.id}.yaml`);
  const todo = existsSync(file) ? (readFileSync(file, "utf8").match(/TODO-confirm/g) ?? []).length : 0;
  if (todo) out.push({ ok: "warn", text: `${todo} setting${todo === 1 ? "" : "s"} still marked TODO-confirm in suppliers/${supplier.id}.yaml` });
  out.push(supplier.termsReviewed ? { ok: true, text: `Terms of use reviewed on ${supplier.termsReviewed}` } : { ok: "warn", text: "Terms of use not reviewed yet (set termsReviewed: yyyy-mm-dd once read)" });
  if (supplier.browser === "manual") out.push({ ok: "warn", text: "This supplier is set to manual: prices come from a price list or by hand" });
  if (opts.agent) {
    const reply = await opts.agent.discover(job, { prompt, signal: new AbortController().signal });
    const r = validateReply(reply, job, supplier, opts.now ?? new Date().toISOString(), { sanity: cfg.rules.priceSanity });
    if (r.status === "found") out.push({ ok: true, text: `Test lookup found ${r.candidates.map((c) => `${c.product.productCode} ${c.product.name} £${(c.product.price.pricePence / 100).toFixed(2)}`).join("; ")} (${r.pages.length} pages)` });
    else if (r.status === "failed") out.push({ ok: false, text: `Test lookup failed: ${r.reason}${r.rejected[0] ? ` (${r.rejected[0].detail})` : ""}` });
    else out.push({ ok: r.status === "not_found" ? "warn" : false, text: `Test lookup: ${r.status.replace("_", " ")}${"note" in r && r.note ? ` (${r.note})` : ""}` });
    for (const x of r.rejected) if (r.status === "found") out.push({ ok: "warn", text: `Rejected: ${x.detail}` });
  }
  return out;
}
