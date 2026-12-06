import type { AppConfig, Supplier } from "../config.js";
import type { Pence } from "../money.js";
import { reasonText, type Pick, type SelectResult } from "../rules/index.js";
import type { IsoDate } from "../types.js";
import { ukDate } from "../dates.js";

export type CellValue = string | number;

export interface RequisitionLine {
  values: Record<string, CellValue>; // keyed by finance-layout column key
  pick: Pick;
  budgetCode: string;
}

export interface Requisition {
  supplier: Supplier;
  header: Record<string, string>; // keyed by finance-layout header key
  lines: RequisitionLine[];
  footer: { goodsPence: Pence; deliveryPence: Pence; surchargePence: Pence; vatPence: Pence; totalPence: Pence };
  surchargeUnknown: boolean;
  /** delivery is shown as £0 because the supplier's charge isn't known */
  deliveryUnknown: boolean;
}

export interface OrderSheet {
  listName: string;
  requisitionDate: IsoDate;
  requisitions: Requisition[];
  byBudget: { code: string; name: string; goodsPence: Pence }[];
  readyCount: number;
  needsYouCount: number;
}

/** Description including pack size, e.g. "Beaker, low form, 250 ml, pack of 10". */
export function describe(name: string, unitLabel: string): string {
  const squash = (x: string) => x.toLowerCase().replace(/\s+/g, "");
  if (!unitLabel || squash(name).includes(squash(unitLabel))) return name;
  // "Boiling Tube (50 pack)", "100/PK", "x 100pcs" already say "Pack of 50/100"
  const n = /^Pack of (\d+)$/.exec(unitLabel)?.[1];
  if (n && new RegExp(`(^|\\D)${n}\\s*(pack|pk|pcs|pieces|/\\s*pk)|(pack|pk|x)\\s*(of\\s*)?${n}(\\D|$)`, "i").test(name)) return name;
  return `${name}, ${unitLabel === "Each" ? "each" : unitLabel.replace(/^Pack/, "pack")}`;
}

const poundsStr = (p: Pence) => (p / 100).toFixed(2);

export function buildOrderSheet(result: SelectResult, cfg: AppConfig, meta: { listName: string; requisitionDate: IsoDate }): OrderSheet {
  const supplierById = new Map(cfg.suppliers.map((s) => [s.id, s]));
  const budget = new Map(cfg.budgetCodes.map((b) => [b.code, b]));
  const d = cfg.layout.defaults;
  const requisitions: Requisition[] = [];
  for (const t of result.supplierTotals) {
    const supplier = supplierById.get(t.supplierId)!;
    const picks = result.picks.filter((p) => p.status === "ready" && p.chosen?.supplierId === t.supplierId);
    const lines: RequisitionLine[] = picks.map((p, i) => {
      const c = p.chosen!;
      const bc = cfg.budgetCodes.length === 1 ? cfg.budgetCodes[0]!.code : p.line.budgetCode ?? "";
      const values: Record<string, CellValue> = {
        line: i + 1,
        productCode: c.code,
        description: describe(c.name, c.unitLabel),
        quantity: c.packs,
        unitOfIssue: c.unitLabel,
        unitPrice: c.pricePence / 100,
        vatCode: c.vatCode,
        nominalCode: budget.get(bc)?.nominal ?? "",
        lineTotal: c.goodsPence / 100,
        budgetCode: bc,
        requested: p.line.description,
        neededBy: p.line.neededBy ? ukDate(p.line.neededBy) : "",
        reason: reasonText(p.reasons),
        sourceUrl: c.sourceUrl ?? "",
        // a date only when the price was read from the supplier's own page; a price she typed or a price list is not a website check
        checkedOn: c.sourceUrl ? ukDate(c.seenAt.slice(0, 10)) : "Not checked on the website",
      };
      return { values, pick: p, budgetCode: bc };
    });
    const depts = [...new Set(picks.map((p) => p.line.department).filter(Boolean))];
    const dates = picks.map((p) => p.line.neededBy).filter((x): x is string => !!x).sort();
    const notes = [`List: ${meta.listName}`];
    if (t.surchargePence) notes.push(`Includes hazardous goods surcharge £${poundsStr(t.surchargePence)}`);
    const deliveryUnknown = t.deliveryPence === 0 && supplier.delivery.chargeUnknown;
    if (deliveryUnknown) notes.push("Delivery charge not known: check with the supplier before submitting");
    if (t.surchargeUnknown) notes.push("Hazardous goods carriage charge not known: ask the supplier before submitting");
    requisitions.push({
      supplier,
      header: {
        supplierName: supplier.name,
        supplierAccount: supplier.accountNumber,
        requisitionDate: ukDate(meta.requisitionDate),
        requestedBy: d.requestedBy,
        department: depts.length === 1 ? depts[0]! : d.department,
        costCentre: d.costCentre,
        deliveryAddress: d.deliveryAddress,
        requiredBy: dates[0] ? ukDate(dates[0]) : "",
        notes: notes.join(". "),
      },
      lines,
      footer: { goodsPence: t.goodsPence, deliveryPence: t.deliveryPence, surchargePence: t.surchargePence, vatPence: t.vatPence, totalPence: t.totalPence },
      surchargeUnknown: !!t.surchargeUnknown,
      deliveryUnknown,
    });
  }
  const spend = new Map<string, number>();
  for (const r of requisitions) for (const l of r.lines) spend.set(l.budgetCode, (spend.get(l.budgetCode) ?? 0) + l.pick.chosen!.goodsPence);
  const byBudget = [...spend.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))
    .map(([code, goodsPence]) => ({ code, name: budget.get(code)?.name ?? code, goodsPence }));
  return {
    listName: meta.listName, requisitionDate: meta.requisitionDate, requisitions, byBudget,
    readyCount: result.picks.filter((p) => p.status === "ready").length,
    needsYouCount: result.picks.filter((p) => p.status === "needs_you").length,
  };
}

/** True while the delivery address is still the shipped placeholder. */
export function addressIsPlaceholder(address: string): boolean {
  return !address.trim() || /\[.*\]/.test(address);
}
