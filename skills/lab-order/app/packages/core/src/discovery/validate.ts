import { GENERIC_CODE_PATTERN, type Supplier } from "../config.js";
import { onDomain, unitLabel } from "../catalogue/addCsv.js";
import { parsePence } from "../money.js";
import { quantityOf, normaliseText, formatQuantity, type Quantity } from "../units.js";
import { tokens } from "../match.js";
import { gradeNote } from "../grade.js";
import type { RuleConfig } from "../config.js";
import { AgentOutputSchema, type RawCandidate } from "./schema.js";
import type { AgentReply, DiscoveryJob, DiscoveryResult, PageVisit, ReviewItem, ValidCandidate } from "./types.js";

const norm = (u: string) => { try { const x = new URL(u); return `${x.host.replace(/^www\./, "")}${x.pathname.replace(/\/+$/, "")}${x.search}`; } catch { return u; } };

export interface ValidateContext {
  /** last known price per product code at this supplier, for the plausibility guard */
  previousPrices?: Map<string, { pricePence: number; packMilli: number }>;
  plausibleDropBp?: number; // default 9000 (90 %)
  sanity?: RuleConfig["priceSanity"];
}

const UNIT_WORDS = new Set(["ml", "l", "g", "kg", "mg", "each", "x", "m", "vol", "v"]);

/** Sizes in text ("500 g", "2500 ml") and strengths ("2 m", "20 vol", "35%"). */
function sizesIn(text: string): string[] {
  return [...normaliseText(text).matchAll(/(\d*\.?\d+) (ml|g)\b/g)].map((m) => `${m[1]} ${m[2]}`);
}
function strengthsIn(text: string): string[] {
  return [...normaliseText(text).matchAll(/(\d*\.?\d+)\s*(m|vol|%)(?![a-z])/g)].map((m) => `${Number(m[1])}${m[2]}`);
}

/**
 * The agent's "same item" is kept only when the words, size and strength agree with the line;
 * otherwise it becomes "Check this" and the technician is asked.
 */
export function corroborates(description: string, name: string, pack: Quantity): boolean {
  const words = [...tokens(description)].filter((t) => !/^\d/.test(t) && !UNIT_WORDS.has(t) && t.length > 1);
  const nameTokens = tokens(name);
  if (words.length === 0 || !words.every((w) => nameTokens.has(w))) return false;
  if (gradeNote(description, name)) return false;
  const sizes = sizesIn(description);
  if (sizes.length && !sizes.includes(formatQuantity(pack))) return false;
  const want = strengthsIn(description);
  if (want.length) {
    const have = strengthsIn(name);
    if (!want.every((w) => have.includes(w))) return false;
  }
  return true;
}

/**
 * Dangerous goods for carriage (what suppliers surcharge): ADR/UN numbers, transport classes, or GHS physical,
 * corrosive and acute-toxicity hazards. An eye irritant (H319) alone is not.
 */
export function isDangerousGoods(hazard: string | null | undefined): boolean {
  if (!hazard) return false;
  return /\bADR\b|\bUN\s?\d{4}\b|class\s*[1-9]\b|GHS0[1-6]\b|\bH2\d\d\b|\bH3(00|01|10|11|14|18|30|31)\b/i.test(hazard);
}

/** Outside the configured range for a school purchase: 1p beakers, £1,340 bottles of NaOH. */
export function outsideSanity(pricePence: number, pack: Quantity, s: RuleConfig["priceSanity"]): string | undefined {
  if (pricePence < s.minPackPence) return `£${(pricePence / 100).toFixed(2)} a pack is too cheap to be right`;
  const byItem = pack.dim === "count" || pack.dim === "length"; // per item, or per metre
  const per = byItem ? (pricePence * 1000) / pack.milli : (pricePence * 1_000_000) / pack.milli;
  const max = byItem ? s.maxEachPence : pack.dim === "volume" ? s.maxPerLitrePence : s.maxPerKgPence;
  const unit = pack.dim === "count" ? "each" : pack.dim === "length" ? "per metre" : pack.dim === "volume" ? "per litre" : "per kg";
  if (per > max) return `£${(per / 100).toFixed(2)} ${unit} is more than the £${(max / 100).toFixed(0)} limit`;
  return undefined;
}

/** Check an agent reply against the schema and the supplier's rules. Pure: no database, no clock (now is passed in). */
const GENERIC_CODE = new RegExp(GENERIC_CODE_PATTERN);

export function validateReply(reply: AgentReply, job: DiscoveryJob, supplier: Supplier, now: string, ctx: ValidateContext = {}): DiscoveryResult {
  if (!reply.ok) return { status: "failed", reason: `agent ${reply.error}: ${reply.detail}`, rejected: [{ reason: "agent_error", detail: `${reply.error}: ${reply.detail}`.slice(0, 500), raw: null }], pages: [] };
  const parsed = AgentOutputSchema.safeParse(reply.raw);
  if (!parsed.success) {
    const iss = parsed.error.issues[0]!;
    return { status: "failed", reason: "reply did not match the expected shape", rejected: [{ reason: "schema", detail: `${iss.path.join(".") || "(root)"}: ${iss.message}`, raw: reply.raw }], pages: [] };
  }
  const out = parsed.data;
  const pages: PageVisit[] = out.pagesVisited;
  const offsite = pages.find((p) => !onDomain(p.url, supplier.domain));
  if (offsite) {
    return { status: "failed", reason: "visited a page off the supplier's site", rejected: [{ reason: "off_domain", detail: `visited ${offsite.url}`, raw: reply.raw }], pages: pages.filter((p) => onDomain(p.url, supplier.domain)) };
  }
  if (out.status !== "found") return { status: out.status, pages, rejected: [], note: out.note };

  const visited = new Set(pages.map((p) => norm(p.url)));
  const codeRe = new RegExp(supplier.productCodePattern);
  const rejected: ReviewItem[] = [];
  const warnings: string[] = [];
  const valid: ValidCandidate[] = [];
  const reject = (reason: ReviewItem["reason"], detail: string, raw: RawCandidate) => { rejected.push({ reason, detail, raw }); };

  for (const c of out.candidates) {
    let pricePence: number;
    try { pricePence = parsePence(String(c.priceExVat)); } catch { reject("price", `price "${c.priceExVat}" is not a number`, c); continue; }
    if (pricePence <= 0) { reject("price", `price ${c.priceExVat} is not above zero`, c); continue; }
    const code = c.productCode.trim();
    // Sites change their code formats, so the supplier's pattern is advice, not a gate: an unfamiliar but
    // ordinary-looking code is saved with a warning. Only text that can't be a product code is refused.
    if (!GENERIC_CODE.test(code)) { reject("code_pattern", `"${code}" is not a product code`, c); continue; }
    if (!codeRe.test(code)) warnings.push(`code ${code} is a new shape for ${supplier.name}; saved anyway`);
    if (!onDomain(c.pageUrl, supplier.domain)) { reject("off_domain", `page ${c.pageUrl} is not on ${supplier.domain}`, c); continue; }
    if (c.sdsUrl && !onDomain(c.sdsUrl, supplier.domain)) { reject("off_domain", `SDS ${c.sdsUrl} is not on ${supplier.domain}`, c); continue; }
    // A price read off a search-results page (which lists codes and prices) is accepted when that page was
    // visited, but it is never "same item": the technician is asked to confirm.
    const readFromSearch = !visited.has(norm(c.pageUrl));
    if (readFromSearch && !pages.some((p) => p.kind === "search")) { reject("page_not_visited", `page ${c.pageUrl} is not in pagesVisited`, c); continue; }
    let pack;
    try { pack = quantityOf(String(c.packSize), c.unit || "each"); if (pack.milli <= 0) throw new Error("empty"); } catch { reject("pack", `pack "${c.packSize} ${c.unit}" is not understood`, c); continue; }
    if (ctx.sanity) {
      const why = outsideSanity(pricePence, pack, ctx.sanity);
      if (why) { reject("price", `${code}: ${why}; check the page`, c); continue; }
    }
    valid.push({
      // "same" only when our own checks agree with the agent; otherwise the technician is asked
      match: c.match === "same" && !readFromSearch ? (corroborates(job.description, c.name, pack) ? "same" : "check") : c.match === "same" ? "check" : c.match,
      product: {
        supplierId: supplier.id, productCode: code, name: c.name.trim(), pack, unitLabel: unitLabel(pack.milli, pack.dim),
        hazardClass: c.hazard ?? undefined, hazardous: isDangerousGoods(c.hazard), sdsUrl: c.sdsUrl ?? undefined, imageUrl: c.imageUrl && /^https:\/\//i.test(c.imageUrl) ? c.imageUrl : undefined, pageUrl: c.pageUrl,
        price: { pricePence, vatCode: "S", stock: c.stock, leadTimeDays: c.leadTimeDays ?? undefined, seenAt: now, sourceUrl: c.pageUrl },
      },
    });
  }

  // Plausibility guard against injected or misread prices: more than 90 % below the previous price
  // for the same code, or below a sibling candidate's price per unit, goes to review.
  const dropBp = ctx.plausibleDropBp ?? 9000;
  const perUnit = (v: ValidCandidate) => v.product.price.pricePence / v.product.pack.milli;
  const kept: ValidCandidate[] = [];
  for (const v of valid) {
    const prev = ctx.previousPrices?.get(v.product.productCode);
    const prevPer = prev ? prev.pricePence / prev.packMilli : undefined;
    // only compare with siblings of the same pack size: a bulk pack is legitimately far cheaper per unit than a small one
    const siblings = valid.filter((o) => o !== v && o.product.pack.dim === v.product.pack.dim && o.product.pack.milli === v.product.pack.milli).map(perUnit);
    const ref = Math.max(prevPer ?? 0, ...siblings, 0);
    if (ref > 0 && perUnit(v) * 10000 < ref * (10000 - dropBp)) {
      rejected.push({ reason: "price", detail: `price £${(v.product.price.pricePence / 100).toFixed(2)} for ${v.product.productCode} is implausibly low; check the page`, raw: v.product });
      continue;
    }
    kept.push(v);
  }
  if (kept.length === 0) return { status: "failed", reason: "no candidate passed the checks", rejected, pages };
  return { status: "found", candidates: kept, rejected, pages, ...(warnings.length ? { warnings } : {}) };
}
