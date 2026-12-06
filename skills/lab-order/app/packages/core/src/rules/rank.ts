import { withinPercent } from "../money.js";
import type { CostedCandidate, DecidedBy, LastOrder } from "./types.js";

/** Rule 6 tie-break order: shorter lead time (unknown last), supplier used last time, then supplier id and code. */
export function tieCompare(a: CostedCandidate, b: CostedCandidate, last?: LastOrder): number {
  const la = a.leadTimeDays ?? Number.POSITIVE_INFINITY;
  const lb = b.leadTimeDays ?? Number.POSITIVE_INFINITY;
  if (la !== lb) return la < lb ? -1 : 1;
  const stockRank = { in: 0, low: 1, unknown: 2, out: 3 } as const;
  if (stockRank[a.stock] !== stockRank[b.stock]) return stockRank[a.stock] - stockRank[b.stock];
  if (last) {
    const ua = a.supplierId === last.supplierId ? 0 : 1;
    const ub = b.supplierId === last.supplierId ? 0 : 1;
    if (ua !== ub) return ua - ub;
  }
  if (a.supplierId !== b.supplierId) return a.supplierId < b.supplierId ? -1 : 1;
  return a.code < b.code ? -1 : a.code > b.code ? 1 : 0;
}

/** Rule 3 (+6): lowest goods total for the quantity, ties broken by rule 6. */
export function rank(survivors: CostedCandidate[], last?: LastOrder): CostedCandidate[] {
  return [...survivors].sort((a, b) => a.goodsPence - b.goodsPence || tieCompare(a, b, last));
}

/** Rules 2, 3, 6: choose from ranked survivors. */
export function choose(ranked: CostedCandidate[], contracted: (supplierId: string) => boolean, contractedWithinBp: number):
  { chosen?: CostedCandidate; decidedBy?: DecidedBy } {
  const cheapest = ranked[0];
  if (!cheapest) return {};
  if (ranked.length === 1) return { chosen: cheapest, decidedBy: "only_option" };
  if (!contracted(cheapest.supplierId)) {
    const pref = ranked.find((c) => contracted(c.supplierId) && withinPercent(c.goodsPence, cheapest.goodsPence, contractedWithinBp));
    if (pref) return { chosen: pref, decidedBy: "contracted" };
  }
  const second = ranked[1]!;
  if (second.goodsPence === cheapest.goodsPence) return { chosen: cheapest, decidedBy: "tie_break" };
  return { chosen: cheapest, decidedBy: "cheapest" };
}
