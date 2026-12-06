import type { DB } from "../catalogue/db.js";
import { allOffers } from "../catalogue/products.js";
import type { StoredList } from "../catalogue/lists.js";
import { slug } from "../match.js";
import { candidatesFor, matchGroups } from "../plan.js";

export interface ExpectedFile {
  lines: Record<string, { code: string | null; synthetic?: boolean }>;
}

export interface AccuracyReport {
  total: number;          // lines with an expected entry
  correct: number;
  falseFound: number;     // expected not found, but a product was saved
  missed: { itemKey: string; expected: string | null; got: string[] }[];
  percent: number;
}

/** Compare saved products for each list line at one supplier with hand-checked codes. */
export function checkCodes(db: DB, list: StoredList, supplierId: string, expected: ExpectedFile): AccuracyReport {
  const offers = allOffers(db);
  const groups = matchGroups(db);
  const r: AccuracyReport = { total: 0, correct: 0, falseFound: 0, missed: [], percent: 0 };
  for (const line of list.lines) {
    const key = slug(line.description);
    const e = expected.lines[key];
    if (!e) continue;
    r.total++;
    const got = candidatesFor(line, offers, groups, new Set([supplierId])).map((c) => c.code);
    const ok = e.code === null ? got.length === 0 : got.includes(e.code);
    if (ok) r.correct++;
    else { r.missed.push({ itemKey: key, expected: e.code, got }); if (e.code === null) r.falseFound++; }
  }
  r.percent = r.total ? Math.floor((r.correct * 100) / r.total) : 0;
  return r;
}
