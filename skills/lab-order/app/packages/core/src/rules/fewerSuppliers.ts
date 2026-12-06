import type { Pick, SupplierInfo, CostedCandidate } from "./types.js";

/**
 * Rule 4b, "auto-route": drop whole suppliers from the order when that lowers the true total.
 * The total counts goods, each supplier's delivery charge (waived over its free-delivery threshold),
 * its hazardous surcharge, and a small allowance per extra supplier (one more requisition to key in,
 * one more delivery to check). Greedy and deterministic: remove the supplier whose removal saves most,
 * repeat until no removal saves anything. Lines the technician chose, contracted picks and sure matches are respected.
 */
export function fewerSuppliers(picks: Pick[], suppliers: SupplierInfo[], extraSupplierPence: number): void {
  const sup = new Map(suppliers.map((s) => [s.id, s]));
  const contracted = new Set(suppliers.filter((s) => s.contracted).map((s) => s.id));
  const live = picks.filter((p) => p.chosen && p.status !== "set_aside");

  const totalFor = (assign: Map<Pick, CostedCandidate>): number => {
    const by = new Map<string, { goods: number; haz: boolean }>();
    for (const [, c] of assign) {
      const t = by.get(c.supplierId) ?? { goods: 0, haz: false };
      t.goods += c.goodsPence; t.haz ||= c.hazardous;
      by.set(c.supplierId, t);
    }
    let total = 0;
    for (const [id, t] of by) {
      const d = sup.get(id)?.delivery;
      const free = d?.freeOverPence ?? null;
      const freeApplies = free !== null && t.goods >= free && !(t.haz && d?.freeExcludesHazardous);
      total += t.goods + (freeApplies ? 0 : d?.chargePence ?? 0) + (t.haz ? d?.hazardousSurchargePence ?? 0 : 0) + extraSupplierPence;
    }
    return total;
  };

  /** best replacement for a pick among `allowed` suppliers, or undefined if it can't move */
  const alternative = (p: Pick, allowed: Set<string>): CostedCandidate | undefined => {
    const cur = p.chosen!;
    let best: CostedCandidate | undefined;
    for (const c of p.ranked) {
      if (!allowed.has(c.supplierId)) continue;
      if (p.decidedBy === "contracted" && !contracted.has(c.supplierId)) continue;
      if (cur.match === "same" && c.match !== "same") continue;
      if (!best || c.goodsPence < best.goodsPence) best = c;
    }
    return best;
  };

  const assign = new Map<Pick, CostedCandidate>(live.map((p) => [p, p.chosen!]));
  const original = new Map(assign);
  for (;;) {
    const used = [...new Set([...assign.values()].map((c) => c.supplierId))].sort();
    if (used.length <= 1) break;
    const now = totalFor(assign);
    let bestSave = 0;
    let bestAssign: Map<Pick, CostedCandidate> | undefined;
    for (const drop of used) {
      const allowed = new Set(used.filter((u) => u !== drop));
      const next = new Map(assign);
      let ok = true;
      for (const [p, c] of assign) {
        if (c.supplierId !== drop) continue;
        if (p.decidedBy === "you") { ok = false; break; }
        const alt = alternative(p, allowed);
        if (!alt) { ok = false; break; }
        next.set(p, alt);
      }
      if (!ok) continue;
      const save = now - totalFor(next);
      if (save > bestSave) { bestSave = save; bestAssign = next; }
    }
    if (!bestAssign) break;
    for (const [p, c] of bestAssign) assign.set(p, c);
  }
  for (const [p, c] of assign) {
    const was = original.get(p)!;
    if (c === was) continue;
    p.runnerUp = was;
    p.chosen = c;
    p.decidedBy = "consolidated";
  }
}
