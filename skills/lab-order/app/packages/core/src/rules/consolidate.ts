import { withinPercent } from "../money.js";
import type { RuleConfig } from "../config.js";
import type { Pick, SupplierInfo } from "./types.js";

/**
 * Rule 4, one deterministic pass. Suppliers are ranked by provisional line count,
 * then goods total, then id. A line may move only to a higher-ranked supplier that
 * has a surviving candidate, when the extra cost is <= £5 OR <= 5% (inclusive).
 * Of the qualifying targets the cheapest wins. A contracted pick only moves to another
 * contracted supplier. Mutates the picks' chosen/decidedBy.
 */
export function consolidate(picks: Pick[], suppliers: SupplierInfo[], cfg: RuleConfig["consolidate"]): void {
  const stats = new Map<string, { n: number; goods: number }>();
  for (const p of picks) {
    if (!p.chosen) continue;
    const s = stats.get(p.chosen.supplierId) ?? { n: 0, goods: 0 };
    s.n++; s.goods += p.chosen.goodsPence;
    stats.set(p.chosen.supplierId, s);
  }
  const order = [...stats.entries()].sort((a, b) => b[1].n - a[1].n || b[1].goods - a[1].goods || (a[0] < b[0] ? -1 : 1)).map(([id]) => id);
  const rankOf = (id: string) => order.indexOf(id);
  const contracted = new Set(suppliers.filter((s) => s.contracted).map((s) => s.id));

  for (const p of picks) {
    const cur = p.chosen;
    if (!cur || p.decidedBy === "you") continue;
    const curRank = rankOf(cur.supplierId);
    let best: typeof cur | undefined;
    for (const c of p.ranked) {
      const r = rankOf(c.supplierId);
      if (r < 0 || r >= curRank) continue;
      if (p.decidedBy === "contracted" && !contracted.has(c.supplierId)) continue;
      if (cur.match === "same" && c.match !== "same") continue; // never trade a sure match for an unsure one
      const extra = c.goodsPence - cur.goodsPence;
      const ok = extra <= cfg.maxExtraPence || withinPercent(c.goodsPence, cur.goodsPence, cfg.maxExtraBp);
      if (!ok) continue;
      if (!best || c.goodsPence < best.goodsPence || (c.goodsPence === best.goodsPence && r < rankOf(best.supplierId))) best = c;
    }
    if (best) {
      p.runnerUp = cur;
      p.chosen = best;
      p.decidedBy = "consolidated";
    }
  }
}
