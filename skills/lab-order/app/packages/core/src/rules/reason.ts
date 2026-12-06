import { formatGBP } from "../money.js";
import { formatQuantity } from "../units.js";
import { shortDate } from "../dates.js";
import type { IsoDate } from "../types.js";
import { arrivalDate } from "./exclude.js";
import type { CostedCandidate, Pick, Reason } from "./types.js";

/** "3 packs of 10", "2 × 500 g", "1 pack of 100", "30 each" */
export function packsText(c: CostedCandidate): string {
  if (c.pack.dim === "count") {
    const per = c.pack.milli / 1000;
    if (per === 1) return `${c.packs} each`;
    return `${c.packs} pack${c.packs === 1 ? "" : "s"} of ${per}`;
  }
  return `${c.packs} × ${c.unitLabel || formatQuantity(c.pack)}`;
}

function qtyText(p: Pick): string {
  return formatQuantity(p.line.qty);
}

export function buildReasons(p: Pick, today: IsoDate, supplierName: (id: string) => string, contractedWithinPct: number, otherLines: number,
  shows: (id: string) => { stock: boolean; leadTime: boolean } = () => ({ stock: true, leadTime: true })): Reason[] {
  const c = p.chosen;
  if (!c) return [];
  const out: Reason[] = [];
  const amount = `for ${qtyText(p)} (${packsText(c)})`;
  switch (p.decidedBy) {
    case "you": out.push({ code: "you", text: `You chose this ${amount}` }); break;
    case "only_option": out.push({ code: "only_option", text: `Only option ${amount}` }); break;
    case "cheapest": out.push({ code: "cheapest", text: c.match === "same" && p.ranked.some((o) => o.match !== "same") ? `Cheapest same item ${amount}` : `Cheapest ${amount}` }); break;
    case "tie_break": {
      const other = p.ranked[1];
      const why = other && (c.leadTimeDays ?? Infinity) < (other.leadTimeDays ?? Infinity) ? "arrives sooner" : "used last time";
      out.push({ code: "tie_break", text: `Same price as ${other ? supplierName(other.supplierId) : "another supplier"} ${amount}, ${why}` });
      break;
    }
    case "contracted": {
      const cheapest = p.ranked[0]!;
      out.push({ code: "contracted", text: `Contracted supplier; ${formatGBP(c.goodsPence - cheapest.goodsPence)} more than ${supplierName(cheapest.supplierId)} (within ${contractedWithinPct}%)` });
      break;
    }
    case "consolidated": {
      const from = p.runnerUp!;
      const extra = c.goodsPence - from.goodsPence;
      out.push({ code: "consolidated", text: extra > 0
        ? `Moved from ${supplierName(from.supplierId)} to save a separate delivery; ${formatGBP(extra)} more for this item but cheaper overall`
        : `Moved from ${supplierName(from.supplierId)} to save a separate delivery, no extra cost` });
      break;
    }
  }
  const arrives = arrivalDate(today, c.leadTimeDays);
  const sh = shows(c.supplierId);
  if (arrives) out.push({ code: "arrives", text: `arrives by ${shortDate(arrives)}` });
  if (!sh.stock && !sh.leadTime && !arrives && c.stock === "unknown") out.push({ code: "not_shown", text: `${supplierName(c.supplierId)} doesn't show stock or delivery times` });
  else {
    if (!arrives) out.push({ code: "lead_unknown", text: sh.leadTime ? "delivery time not shown" : `${supplierName(c.supplierId)} doesn't show delivery times` });
    if (c.stock === "unknown") out.push({ code: "stock_unknown", text: sh.stock ? "stock not shown" : `${supplierName(c.supplierId)} doesn't show stock` });
  }
  if (!arrives && p.line.neededBy) out.push({ code: "arrival_unknown", text: `can't confirm it arrives by ${shortDate(p.line.neededBy)}` });
  if (c.stock === "low") out.push({ code: "stock_low", text: "low stock" });
  const cheaperMaybe = p.ranked.find((o) => o.match !== "same" && o.goodsPence < c.goodsPence);
  if (c.match === "same" && cheaperMaybe) out.push({ code: "cheaper_unconfirmed", text: `${supplierName(cheaperMaybe.supplierId)} may be cheaper (${formatGBP(cheaperMaybe.goodsPence)}) but isn't confirmed as the same item` });
  if (otherLines > 0) out.push({ code: "same_supplier", text: `same supplier as ${otherLines} other line${otherLines === 1 ? "" : "s"}` });
  return out;
}

/** Join reasons into the one-line text the technician sees, capitalised. */
export function reasonText(reasons: Reason[]): string {
  const s = reasons.map((r) => r.text).join("; ");
  return s ? s[0]!.toUpperCase() + s.slice(1) : s;
}
