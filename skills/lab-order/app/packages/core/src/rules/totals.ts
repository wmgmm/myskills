import { vatPence, formatGBP } from "../money.js";
import type { Flag, Pick, SupplierInfo, SupplierTotal } from "./types.js";

/**
 * Rule 5: per-supplier totals over Ready lines. Delivery is waived once goods reach the
 * free-delivery threshold; the hazardous surcharge is charged once per requisition when any
 * line is hazardous and is never waived. Delivery and surcharge are standard-rated.
 * VAT is worked out per requisition per VAT code, rounded half up.
 */
export function supplierTotals(picks: Pick[], suppliers: SupplierInfo[], vatRatesBp: Record<string, number>, defaultVatCode: string,
  cfg: { freeDeliveryNudgePence: number }): { totals: SupplierTotal[]; flags: Flag[] } {
  const bySupplier = new Map<string, Pick[]>();
  for (const p of picks) {
    if (p.status !== "ready" || !p.chosen) continue;
    const arr = bySupplier.get(p.chosen.supplierId) ?? [];
    arr.push(p);
    bySupplier.set(p.chosen.supplierId, arr);
  }
  const totals: SupplierTotal[] = [];
  const flags: Flag[] = [];
  for (const s of suppliers) {
    const ps = bySupplier.get(s.id);
    if (!ps) continue;
    const goods = ps.reduce((a, p) => a + p.chosen!.goodsPence, 0);
    const free = s.delivery.freeOverPence;
    const haz = ps.some((p) => p.chosen!.hazardous);
    const freeApplies = free !== null && goods >= free && !(haz && s.delivery.freeExcludesHazardous);
    const delivery = freeApplies ? 0 : s.delivery.chargePence;
    const surcharge = haz ? s.delivery.hazardousSurchargePence : 0;
    const netByCode = new Map<string, number>();
    for (const p of ps) netByCode.set(p.chosen!.vatCode, (netByCode.get(p.chosen!.vatCode) ?? 0) + p.chosen!.goodsPence);
    netByCode.set(defaultVatCode, (netByCode.get(defaultVatCode) ?? 0) + delivery + surcharge);
    let vat = 0;
    for (const [code, net] of netByCode) {
      const rate = vatRatesBp[code];
      if (rate === undefined) throw new Error(`Unknown VAT code "${code}"`);
      vat += vatPence(net, rate);
    }
    const t: SupplierTotal = {
      supplierId: s.id, lineCount: ps.length, goodsPence: goods, deliveryPence: delivery, surchargePence: surcharge,
      vatPence: vat, totalPence: goods + delivery + surcharge + vat,
    };
    if (s.delivery.hazardousSurchargeUnknown && ps.some((p) => p.chosen!.hazardous)) t.surchargeUnknown = true;
    if (free !== null && !(haz && s.delivery.freeExcludesHazardous)) { // no nudge when free delivery can't apply anyway
      const gap = free - goods;
      if (gap > 0 && gap <= cfg.freeDeliveryNudgePence) {
        t.toFreeDeliveryPence = gap;
        flags.push({ kind: "free_delivery", supplierId: s.id, gapPence: gap, text: `${formatGBP(gap)} to free delivery at ${s.name}` });
      }
    }
    totals.push(t);
  }
  return { totals, flags };
}
