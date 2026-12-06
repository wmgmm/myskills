import { formatGBP, risesOver } from "../money.js";
import { itemKey } from "../match.js";
import type { RestrictedItem } from "../config.js";
import { restrictedMatch } from "./exclude.js";
import { gradeNote } from "../grade.js";
import { packsText } from "./reason.js";
import type { LastOrder, NeedsYou, Pick } from "./types.js";

/** The decisions only the technician can make. Returns one entry per trigger that fires. */
export function needsYou(p: Pick, ctx: {
  restricted: RestrictedItem[];
  budgetCodes: string[];
  lastOrder?: LastOrder | undefined;
  cfg: { priceRiseBp: number; closeCallPence: number };
  supplierName: (id: string) => string;
  lookupNote?: string | undefined;
  decisions?: import("./types.js").LineDecisions | undefined;
}): NeedsYou[] {
  const out: NeedsYou[] = [];
  const d = ctx.decisions;
  if (d?.setAside) return out;
  const r = d?.restrictedOk ? undefined : restrictedMatch(p.line.description, ctx.restricted);
  if (r) out.push({ trigger: "restricted", text: `Restricted item (${r.note || r.name}). Check before ordering` });

  const c = p.chosen;
  if (!c) {
    if (!r) {
      const why = p.rejected.map((x) => x.text).join("; ");
      const parts = [why && `Nothing suitable: ${why}`, ctx.lookupNote].filter(Boolean);
      out.push({ trigger: "no_candidate", text: parts.length ? parts.join(". ") : "No supplier has this" });
    }
  } else {
    const yours = p.decidedBy === "you";
    const grade = gradeNote(p.line.description, c.name);
    if (c.match !== "same" && !yours) out.push({ trigger: "match_unclear", text: `Check this is the same item: ${c.name} (${ctx.supplierName(c.supplierId)})${grade ? `. ${grade}` : ""}` });

    const last = ctx.lastOrder;
    // a price rise is the same supplier charging more for the same kind of pack; a different supplier is just a different option
    if (last && last.supplierId === c.supplierId && last.pack.dim === c.pack.dim) {
      // price per base unit now vs then, by cross-multiplication (integers)
      const now = c.pricePence * last.pack.milli;
      const before = last.pricePence * c.pack.milli;
      const accepted = d?.acceptPrice && d.acceptPrice.productId === c.productId && d.acceptPrice.pricePence === c.pricePence;
      if (!accepted && risesOver(now, before, ctx.cfg.priceRiseBp)) {
        const pct = Math.round(((now - before) / before) * 100);
        const sameShape = last.pack.milli === c.pack.milli && last.pack.dim === c.pack.dim;
        const detail = sameShape ? ` (${formatGBP(last.pricePence)} → ${formatGBP(c.pricePence)})` : "";
        out.push({ trigger: "price_rise", text: `Price up ${pct}% since last order${detail}` });
      }
    }

    // compare like with like: sure matches against sure matches
    const [a, b] = p.ranked.filter((o) => o.match === c.match);
    if (a && b && !yours && p.decidedBy !== "contracted" && p.decidedBy !== "consolidated") {
      const gap = b.goodsPence - a.goodsPence;
      const differ = a.pack.milli !== b.pack.milli || (a.brand ?? "") !== (b.brand ?? "");
      if (gap <= ctx.cfg.closeCallPence && differ) {
        out.push({ trigger: "close_call", text: `Two options within ${formatGBP(gap)}: ${packsText(a)} from ${ctx.supplierName(a.supplierId)} or ${packsText(b)} from ${ctx.supplierName(b.supplierId)}` });
      }
    }
  }

  // with one budget (or none configured) every line is charged to it: nothing to ask
  if (ctx.budgetCodes.length <= 1) { /* one budget */ }
  else if (!p.line.budgetCode) out.push({ trigger: "no_budget_code", text: "No budget code" });
  else if (!ctx.budgetCodes.includes(p.line.budgetCode)) out.push({ trigger: "no_budget_code", text: `Budget code ${p.line.budgetCode} not recognised` });
  return out;
}

export function groupKeyOf(description: string): string {
  return itemKey(description);
}
