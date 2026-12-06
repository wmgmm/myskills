import ExcelJS from "exceljs";
import type { AppConfig } from "../config.js";
import { reasonText, packsText, cost, type SelectResult, type Pick, type Candidate } from "../rules/index.js";
import { formatQuantity, type Quantity } from "../units.js";
import { formatGBP } from "../money.js";
import { GBP, tabName } from "./xlsx.js";

const MATCH_LABEL = { same: "Same item", check: "Check this", unsure: "Unsure" } as const;
const STOCK_LABEL = { in: "In stock", low: "Low stock", out: "Out of stock", unknown: "Not shown" } as const;

export const TRIGGER_LABEL = {
  no_candidate: "Missing item",
  match_unclear: "Confirm a match",
  price_rise: "Price rise",
  close_call: "Choose between close options",
  no_budget_code: "Set a budget code",
  restricted: "Restricted item",
} as const;

export interface OptionRow {
  line: number;
  item: string;
  need: string;
  supplier: string;
  code: string;
  name: string;
  match: string;
  packs: string;
  packPrice: number | "";
  total: number | "";
  unitPrice: string;
  stock: string;
  leadTime: number | "";
  hazard: string;
  sds: string;
  source: string;
  checked: string;
  outcome: string;
}

function outcomeFor(p: Pick, c: Candidate): string {
  const rej = p.rejected.find((r) => r.candidate.productId === c.productId);
  if (rej) return rej.text.replace(/^[^:]+: /, "").replace(/^./, (x) => x.toUpperCase());
  if (p.chosen?.productId === c.productId) return p.status === "ready" ? `Picked: ${reasonText(p.reasons)}` : `Best option, needs you: ${p.needsYou.map((n) => n.text).join("; ")}`;
  const idx = p.ranked.findIndex((r) => r.productId === c.productId);
  return idx >= 0 ? `Option ${idx + 1} by total cost` : "";
}

export function optionRows(result: SelectResult, cfg: AppConfig, candidatesByLine: Map<string, Candidate[]>): OptionRow[] {
  const name = new Map(cfg.suppliers.map((s) => [s.id, s.name]));
  const rows: OptionRow[] = [];
  for (const p of result.picks) {
    const cands = candidatesByLine.get(p.lineId) ?? [];
    if (cands.length === 0) {
      rows.push({ line: Number(p.lineId), item: p.line.description, need: formatQuantity(p.line.qty), supplier: "", code: "", name: "", match: "", packs: "", packPrice: "", total: "", unitPrice: "", stock: "", leadTime: "", hazard: "", sds: "", source: "", checked: "", outcome: "No supplier has this" });
      continue;
    }
    for (const c of cands) {
      const costed = p.ranked.find((r) => r.productId === c.productId) ?? cost(p.line, c);
      rows.push({
        line: Number(p.lineId), item: p.line.description, need: formatQuantity(p.line.qty),
        supplier: name.get(c.supplierId) ?? c.supplierId, code: c.code, name: c.name, match: MATCH_LABEL[c.match],
        packs: costed ? packsText(costed) : "", packPrice: c.pricePence / 100, total: costed ? costed.goodsPence / 100 : "",
        unitPrice: unitPriceText(c.pricePence, c.pack),
        stock: STOCK_LABEL[c.stock], leadTime: c.leadTimeDays ?? "", hazard: c.hazardClass ?? (c.hazardous ? "Hazardous" : ""),
        sds: c.sdsUrl ?? "", source: c.sourceUrl ?? "", checked: c.seenAt.slice(0, 10), outcome: outcomeFor(p, c),
      });
    }
  }
  return rows;
}

/** "£1.84 each", "£2.48 per L", "£17.80 per kg" — per item for counts, per litre or kilo otherwise. */
export function unitPriceText(pricePence: number, pack: Quantity): string {
  if (pack.milli <= 0) return "";
  if (pack.dim === "count") return `${formatGBP(Math.round((pricePence * 1000) / pack.milli))} each`;
  if (pack.dim === "length") return `${formatGBP(Math.round((pricePence * 1000) / pack.milli))} per m`;
  // pence per litre/kg = price * 1,000,000 / milli (milli = thousandths of ml or g)
  const per = Math.round((pricePence * 1_000_000) / pack.milli);
  return `${formatGBP(per)} per ${pack.dim === "volume" ? "L" : "kg"}`;
}

export interface NeedsYouRow { line: number; item: string; decision: string; detail: string }

export function needsYouRows(result: SelectResult): NeedsYouRow[] {
  return result.picks.flatMap((p) => p.needsYou.map((n) => ({ line: Number(p.lineId), item: p.line.description, decision: TRIGGER_LABEL[n.trigger], detail: n.text })));
}

/** Options workbook: every candidate per line, plus the open decisions. For checking, not keying in. */
export async function optionsXlsx(result: SelectResult, cfg: AppConfig, candidatesByLine: Map<string, Candidate[]>): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const used = new Set<string>();
  const ws = wb.addWorksheet(tabName("Options", used));
  const cols: [keyof OptionRow, string, number][] = [
    ["line", "Line", 6], ["item", "Item", 34], ["need", "Need", 10], ["supplier", "Supplier", 24], ["code", "Product code", 14],
    ["name", "Product", 40], ["match", "Match", 11], ["packs", "Packs", 16], ["packPrice", "Pack price ex VAT", 12],
    ["total", "Total ex VAT", 12], ["unitPrice", "Unit price", 16], ["stock", "Stock", 12], ["leadTime", "Lead time (days)", 10],
    ["hazard", "Hazard", 14], ["sds", "SDS link", 30], ["source", "Source page", 30], ["checked", "Date checked", 12], ["outcome", "Outcome", 60],
  ];
  ws.addRow(cols.map((c) => c[1])).font = { bold: true };
  cols.forEach((c, i) => { ws.getColumn(i + 1).width = c[2]; });
  for (const r of optionRows(result, cfg, candidatesByLine)) {
    const row = ws.addRow(cols.map((c) => (r[c[0]] === "" ? null : r[c[0]])));
    for (const k of ["packPrice", "total"] as const) {
      const i = cols.findIndex((c) => c[0] === k) + 1;
      if (typeof r[k] === "number") { row.getCell(i).numFmt = GBP; row.getCell(i).alignment = { horizontal: "right" }; }
    }
    for (const k of ["sds", "source"] as const) {
      const i = cols.findIndex((c) => c[0] === k) + 1;
      if (r[k]) row.getCell(i).value = { text: r[k], hyperlink: r[k] };
    }
  }
  ws.views = [{ state: "frozen", ySplit: 1 }];

  const ny = wb.addWorksheet(tabName("Needs you", used));
  ny.addRow(["Line", "Item", "Decision", "Detail"]).font = { bold: true };
  [6, 34, 28, 80].forEach((w, i) => { ny.getColumn(i + 1).width = w; });
  for (const r of needsYouRows(result)) ny.addRow([r.line, r.item, r.decision, r.detail]);
  if (result.flags.length) {
    ny.addRow([]);
    ny.addRow(["Suggestions"]).font = { bold: true };
    for (const f of result.flags) ny.addRow(["", "", "Top up for free delivery", f.text]);
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
