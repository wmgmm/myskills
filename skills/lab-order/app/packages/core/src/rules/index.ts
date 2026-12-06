import type { RuleConfig } from "../config.js";
import { exclude } from "./exclude.js";
import { rank, choose } from "./rank.js";
import { consolidate } from "./consolidate.js";
import { fewerSuppliers } from "./fewerSuppliers.js";
import { supplierTotals } from "./totals.js";
import { needsYou, groupKeyOf } from "./needsYou.js";
import { buildReasons } from "./reason.js";
import type { Pick, SelectInput, SelectResult } from "./types.js";

export * from "./types.js";
export { exclude, restrictedMatch, arrivalDate } from "./exclude.js";
export { rank, choose, tieCompare } from "./rank.js";
export { consolidate } from "./consolidate.js";
export { fewerSuppliers } from "./fewerSuppliers.js";
export { supplierTotals } from "./totals.js";
export { needsYou, groupKeyOf } from "./needsYou.js";
export { buildReasons, reasonText, packsText } from "./reason.js";
export { cost, packsNeeded } from "./cost.js";

/** Run the selection rules over a whole list. Pure: same input, same output. */
export function selectOrder(input: SelectInput, cfg: RuleConfig): SelectResult {
  const sup = new Map(input.suppliers.map((s) => [s.id, s]));
  const name = (id: string) => sup.get(id)?.name ?? id;
  const isContracted = (id: string) => sup.get(id)?.contracted ?? false;

  // Rules 1, 2, 3, 6 per line
  const picks: Pick[] = input.lines.map((line) => {
    const last = input.lastOrders.get(groupKeyOf(line.description));
    const d = input.decisions?.get(line.id);
    const notThis = new Set(d?.notThis ?? []);
    const cands = (input.candidatesByLine.get(line.id) ?? []).filter((c) => !notThis.has(c.productId));
    const { survivors, rejected } = exclude(line, cands, input.restricted, input.today, name, !!d?.restrictedOk);
    const all = rank(survivors, last);
    // Same-item matches come first: an unconfirmed cheaper product doesn't block a line that is otherwise ready.
    const same = all.filter((c) => c.match === "same");
    const ranked = same.length ? [...same, ...all.filter((c) => c.match !== "same")] : all;
    let { chosen, decidedBy } = choose(same.length ? same : all, isContracted, cfg.contractedWithinBp);
    if (decidedBy === "only_option" && same.length && same.length < all.length) decidedBy = "cheapest";
    if (d?.setAside) { chosen = undefined; decidedBy = undefined; }
    else if (d?.choose !== undefined) {
      const mine = ranked.find((c) => c.productId === d.choose);
      if (mine) { chosen = mine; decidedBy = "you"; } // a choice that no longer survives rule 1 is ignored
    }
    return { lineId: line.id, line, status: d?.setAside ? "set_aside" : "ready", chosen, runnerUp: chosen ? ranked.find((c) => c !== chosen) : undefined, ranked, decidedBy, reasons: [], needsYou: [], rejected };
  });

  // Rule 4
  consolidate(picks, input.suppliers, cfg.consolidate);
  // Rule 4b: fewer suppliers when it lowers the real total (delivery included)
  if (cfg.extraSupplierPence !== undefined) fewerSuppliers(picks, input.suppliers, cfg.extraSupplierPence);

  // Needs-you triggers
  for (const p of picks) {
    p.needsYou = needsYou(p, {
      restricted: input.restricted, budgetCodes: input.budgetCodes, cfg, supplierName: name,
      lastOrder: input.lastOrders.get(groupKeyOf(p.line.description)),
      lookupNote: input.lookupNotes?.get(p.lineId),
      decisions: input.decisions?.get(p.lineId),
    });
    if (p.status === "set_aside") { p.reasons = [{ code: "set_aside", text: input.decisions?.get(p.lineId)?.setAside === "later" ? "Order later" : "Skipped" }]; continue; }
    p.status = p.needsYou.length ? "needs_you" : "ready";
  }

  // Reasons (need final supplier line counts)
  const readyBySupplier = new Map<string, number>();
  for (const p of picks) if (p.status === "ready" && p.chosen) readyBySupplier.set(p.chosen.supplierId, (readyBySupplier.get(p.chosen.supplierId) ?? 0) + 1);
  for (const p of picks) {
    if (p.status === "set_aside") continue;
    const others = p.chosen ? (readyBySupplier.get(p.chosen.supplierId) ?? 0) - (p.status === "ready" ? 1 : 0) : 0;
    p.reasons = buildReasons(p, input.today, name, cfg.contractedWithinBp / 100, others, (id) => sup.get(id)?.shows ?? { stock: true, leadTime: true });
  }

  // Rule 5
  const { totals, flags } = supplierTotals(picks, input.suppliers, input.vatRatesBp, input.defaultVatCode, cfg);
  const ignored = new Set(input.ignoreFreeDelivery ?? []);
  return { picks, supplierTotals: totals, flags: flags.filter((f) => !ignored.has(f.supplierId)) };
}
