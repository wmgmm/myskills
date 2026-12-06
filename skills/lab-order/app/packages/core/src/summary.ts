import type { AppConfig } from "./config.js";
import type { OrderPlan } from "./plan.js";
import { reasonText, packsText } from "./rules/index.js";
import type { CostedCandidate } from "./rules/types.js";
import { cost } from "./rules/cost.js";

export interface SummaryOption { productId: number; supplier: string; code: string; name: string; packs: string; goodsPence: number; match: string; url: string | null; checked: string }
export interface OrderSummary {
  list: string;
  picked: { line: number; item: string; chosen: SummaryOption; why: string }[];
  questions: { line: number; item: string; ask: string[]; kinds: string[]; suggested: SummaryOption | null; others: SummaryOption[] }[];
  notFound: { line: number; item: string; why: string }[];
  setAside: { line: number; item: string; how: string }[];
  suppliers: { name: string; lines: number; goodsPence: number; deliveryPence: number; deliveryUnknown: boolean; surchargePence: number; vatPence: number; totalPence: number }[];
  totals: { goodsPence: number; deliveryPence: number; surchargePence: number; exVatPence: number; vatPence: number; incVatPence: number };
  /** per line, the cheapest usable option at each supplier (fresh browsing and reused prices alike), cheapest first */
  prices: { line: number; item: string; bySupplier: { supplier: string; goodsPence: number; packs: string; match: string }[] }[];
}

const MATCH: Record<string, string> = { same: "same item", check: "check this", unsure: "unsure" };

/** A plain summary of what the rules decided: what's picked, what needs the technician, what wasn't found. */
export function orderSummary(plan: OrderPlan, cfg: AppConfig): OrderSummary {
  const name = (id: string) => cfg.suppliers.find((s) => s.id === id)?.name ?? id;
  const opt = (c: CostedCandidate): SummaryOption => ({
    productId: c.productId, supplier: name(c.supplierId), code: c.code, name: c.name, packs: packsText(c), goodsPence: c.goodsPence,
    match: MATCH[c.match] ?? c.match, url: c.sourceUrl ?? null, checked: c.seenAt.slice(0, 10),
  });
  const s: OrderSummary = { list: plan.list.name, picked: [], questions: [], notFound: [], setAside: [], suppliers: [], prices: [], totals: { goodsPence: 0, deliveryPence: 0, surchargePence: 0, exVatPence: 0, vatPence: 0, incVatPence: 0 } };
  for (const p of plan.result.picks) {
    const line = Number(p.lineId), item = p.line.description;
    const best = new Map<string, CostedCandidate>();
    // restricted products are held back until she says ok, but their prices still belong on the progress line
    const held = p.rejected.filter((x) => x.why === "restricted").map((x) => cost(p.line, x.candidate)).filter((c): c is CostedCandidate => !!c);
    for (const c of [...p.ranked, ...held]) { const b = best.get(c.supplierId); if (!b || c.goodsPence < b.goodsPence) best.set(c.supplierId, c); }
    s.prices.push({ line, item, bySupplier: [...best.values()].sort((a, b) => a.goodsPence - b.goodsPence)
      .map((c) => ({ supplier: name(c.supplierId), goodsPence: c.goodsPence, packs: packsText(c), match: MATCH[c.match] ?? c.match })) });
    if (p.status === "set_aside") s.setAside.push({ line, item, how: reasonText(p.reasons) });
    else if (p.status === "ready" && p.chosen) s.picked.push({ line, item, chosen: opt(p.chosen), why: reasonText(p.reasons) });
    else if (!p.chosen && !p.ranked.length && held.length) {
      // found, but held back as restricted: a question for her (order it / leave it off), not "not found"
      const byPrice = [...held].sort((a, b) => a.goodsPence - b.goodsPence);
      s.questions.push({ line, item, ask: p.needsYou.map((n) => n.text), kinds: ["restricted"], suggested: opt(byPrice[0]!), others: byPrice.slice(1, 4).map(opt) });
    }
    else if (!p.chosen && !p.ranked.length) s.notFound.push({ line, item, why: p.needsYou.map((n) => n.text).join(". ") });
    else s.questions.push({
      line, item, ask: p.needsYou.map((n) => n.text), kinds: p.needsYou.map((n) => n.trigger),
      suggested: p.chosen ? opt(p.chosen) : null, others: p.ranked.filter((c) => c !== p.chosen).slice(0, 3).map(opt),
    });
  }
  for (const t of plan.result.supplierTotals) {
    const sup = cfg.suppliers.find((x) => x.id === t.supplierId);
    s.suppliers.push({ name: name(t.supplierId), lines: t.lineCount, goodsPence: t.goodsPence, deliveryPence: t.deliveryPence, deliveryUnknown: t.deliveryPence === 0 && !!sup?.delivery.chargeUnknown, surchargePence: t.surchargePence, vatPence: t.vatPence, totalPence: t.totalPence });
    s.totals.goodsPence += t.goodsPence; s.totals.deliveryPence += t.deliveryPence; s.totals.surchargePence += t.surchargePence; s.totals.vatPence += t.vatPence;
  }
  s.totals.exVatPence = s.totals.goodsPence + s.totals.deliveryPence + s.totals.surchargePence;
  s.totals.incVatPence = s.totals.exVatPence + s.totals.vatPence;
  return s;
}
