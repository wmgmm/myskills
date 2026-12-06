import { readFileSync } from "node:fs";
import { GENERIC_CODE_PATTERN, type Supplier } from "../config.js";
import { formatQuantity } from "../units.js";
import type { DiscoveryJob } from "./types.js";

/** Make list text safe to quote inside the prompt: one line, no backticks or quotes, bounded length. */
export function sanitiseForPrompt(text: string): string {
  return text.replace(/[\r\n\t]+/g, " ").replace(/[`"\\{}]/g, "'").replace(/\s+/g, " ").trim().slice(0, 200);
}

/**
 * Words for the supplier's site search: pack sizes ("2.5 L", "500 g", "x 30") are dropped because site
 * searches often return nothing when they are included (seen on Breckland). Strengths ("2 M", "20 vol") stay.
 */
export function searchQuery(description: string): string {
  // Site searches choke on sizes, counts, percentages and dimensions ("500 g", "100", "1%", "22x22"), so they are dropped and
  // the reader picks the right size from the results. Strengths that name the product ("2 M", "20 vol") are kept: they help.
  const clean = sanitiseForPrompt(description);
  const toks = clean.replace(/[,()/]/g, " ").split(/\s+/).filter(Boolean);
  const out: string[] = [];
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]!, next = toks[i + 1] ?? "";
    if (/^\d*\.?\d+$/.test(t) && /^(M|vol)$/i.test(next)) { out.push(t, next); i++; continue; } // "2 M", "20 vol"
    if (/^\d*\.?\d+M$/.test(t)) { out.push(t); continue; }                                     // "1M"
    if (/\d/.test(t) || t === "%") continue;                                                       // 500g, 1%, 22x22, 100
    if (/^(x|ml|l|litres?|g|kg|mg|mm|cm|pack|packs|box|boxes|books?|tubs?|bottles?|sachets?|of|pk)$/i.test(t)) continue; // units, pack words
    out.push(t);
  }
  const words = out.join(" ");
  return words || clean.replace(/\s+/g, " ").trim();
}

/** The search address for this item, or undefined when the site's own search box must be used. */
export function searchAddress(job: DiscoveryJob, supplier: Supplier): string | undefined {
  if (!supplier.searchUrl) return undefined;
  const words = searchQuery(job.description);
  return supplier.searchUrl
    .replace("{query}", encodeURIComponent(words).replace(/%20/g, "+"))
    .replace("{queryPct}", encodeURIComponent(words))
    .replace("{querySlug}", words.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));
}

function searchStep(job: DiscoveryJob, supplier: Supplier): string {
  const url = searchAddress(job, supplier);
  return url
    ? `Search by opening this address: ${url} (if it shows an error page, use the site's search box instead).`
    : `There is no search address: open https://${supplier.domain}/ and use the site's own search box.`;
}

export function fillPrompt(template: string, job: DiscoveryJob, supplier: Supplier, delaySeconds: number): string {
  const values: Record<string, string> = {
    description: sanitiseForPrompt(job.description),
    quantity: formatQuantity(job.qty),
    supplierName: supplier.name,
    domain: supplier.domain,
    searchStep: searchStep(job, supplier),
    searchWords: searchQuery(job.description),
    codeHint: supplier.productCodePattern === GENERIC_CODE_PATTERN
      ? "Use the supplier's own product code (catalogue number, item code or SKU) exactly as the page shows it."
      : `Their product codes look like this regular expression: ${supplier.productCodePattern}`,
    loginRequired: supplier.loginRequired ? "yes" : "no",
    delaySeconds: String(delaySeconds),
  };
  const out = template.replace(/\{\{(\w+)\}\}/g, (_m, k: string) => {
    const v = values[k];
    if (v === undefined) throw new Error(`Unknown placeholder {{${k}}} in prompt template`);
    return v;
  });
  if (/\{\{|\}\}/.test(out)) throw new Error("Unfilled placeholder left in prompt");
  return out;
}

export function loadPromptTemplate(root: string): string {
  return readFileSync(`${root}/prompts/discover.md`, "utf8");
}
