import { addDays, shortDate } from "../dates.js";
import type { IsoDate, LineItem } from "../types.js";
import type { RestrictedItem } from "../config.js";
import type { Candidate, CostedCandidate, Rejection } from "./types.js";
import { cost } from "./cost.js";

export function restrictedMatch(text: string, list: RestrictedItem[]): RestrictedItem | undefined {
  return list.find((r) => new RegExp(r.pattern, "i").test(text));
}

export function arrivalDate(today: IsoDate, leadTimeDays: number | undefined): IsoDate | undefined {
  return leadTimeDays === undefined ? undefined : addDays(today, leadTimeDays);
}

/** Rule 1: drop restricted, discontinued, out-of-stock, late, and unit-mismatched candidates. */
export function exclude(line: LineItem, cands: Candidate[], restricted: RestrictedItem[], today: IsoDate, supplierName: (id: string) => string, restrictedOk = false):
  { survivors: CostedCandidate[]; rejected: Rejection[] } {
  const survivors: CostedCandidate[] = [];
  const rejected: Rejection[] = [];
  const who = (c: Candidate) => supplierName(c.supplierId);
  for (const c of cands) {
    const r = restrictedOk ? undefined : restrictedMatch(c.name, restricted);
    if (r) { rejected.push({ candidate: c, why: "restricted", text: `${who(c)}: restricted (${r.note || r.name})` }); continue; }
    if (c.discontinued) { rejected.push({ candidate: c, why: "discontinued", text: `${who(c)}: discontinued` }); continue; }
    if (c.stock === "out") { rejected.push({ candidate: c, why: "out_of_stock", text: `${who(c)}: out of stock` }); continue; }
    const arrives = arrivalDate(today, c.leadTimeDays);
    if (line.neededBy && arrives && arrives > line.neededBy) {
      rejected.push({ candidate: c, why: "too_late", text: `${who(c)}: arrives ${shortDate(arrives)}, after ${shortDate(line.neededBy)}` });
      continue;
    }
    const costed = cost(line, c);
    if (!costed) { rejected.push({ candidate: c, why: "unit_mismatch", text: `${who(c)}: sold by ${c.unitLabel}, can't work out how many` }); continue; }
    survivors.push(costed);
  }
  return { survivors, rejected };
}
