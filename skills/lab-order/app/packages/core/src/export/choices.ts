import type ExcelJS from "exceljs";
import type { AppConfig } from "../config.js";
import type { Candidate, SelectResult } from "../rules/index.js";
import { formatQuantity } from "../units.js";
import { formatGBP } from "../money.js";
import { bestFor } from "./form.js";
import { cost } from "../rules/cost.js";
import { GBP } from "./xlsx.js";

/** One row of the "How we chose" tab: every line of the list, what each supplier charges, what was picked and why, in plain words. */
export interface ChoiceRow {
  label: number; item: string; need: string;
  /** per supplier, in `suppliers` order: the price for what she needs, or undefined when that supplier has nothing */
  prices: ({ pounds: number; sure: boolean; chosen: boolean } | undefined)[];
  boughtFrom: string; code: string; total: number | "";
  light: "green" | "amber" | "red";
  why: string;
}
/** One row of the "Everything we found" tab: one product read from a supplier's site (or typed on her form) for one line. */
export interface FoundRow {
  label: number; item: string; supplier: string; code: string; name: string; exact: boolean; soldAs: string;
  packPrice: number | ""; total: number | ""; state: "green" | "amber" | "other" | "ruled_out" | "none"; link: string; note: string;
}
export interface Choices { labelHead: string; suppliers: string[]; rows: ChoiceRow[]; found?: FoundRow[]; /** extra plain lines for the Summary tab, written for her (lists/<name>-notes.txt) */ extra?: string[] }

/**
 * Every product found for every line, including the ones not chosen and the ones ruled out (`notThis`: product ids per line id),
 * so the order workbook is the whole record and no second file is needed.
 */
export function foundRows(result: SelectResult, cfg: AppConfig, candidatesByLine: Map<string, Candidate[]>, notThis: Map<string, number[]> = new Map(), remarks: Map<string, string> = new Map(), labels?: Map<string, number>): FoundRow[] {
  const sup = (id: string) => cfg.suppliers.find((s) => s.id === id)?.name ?? id;
  return result.picks.flatMap((p): FoundRow[] => {
    const label = labels?.get(p.lineId) ?? Number(p.lineId), item = p.line.description;
    const cands = candidatesByLine.get(p.lineId) ?? [];
    if (!cands.length) return [{ label, item, supplier: "", code: "", name: "Nothing found at any supplier", exact: false, soldAs: "", packPrice: "", total: "", state: "none", link: "", note: cfg.suppliers.map((s) => remarks.get(`${p.lineId}|${s.id}`)).find(Boolean) ?? "" }];
    const out = new Set(notThis.get(p.lineId) ?? []), on = p.status === "ready" ? p.chosen?.productId : undefined;
    // the supplier's note was written about one product: the one on the order, else the one shown for that supplier on the form
    const noted = new Map(cfg.suppliers.map((s) => [s.id, (p.chosen?.supplierId === s.id ? p.chosen : bestFor(p.line, cands.filter((c) => !out.has(c.productId)), s.id) ?? cands.find((c) => c.supplierId === s.id))?.productId]));
    return cands.map((c) => {
      const costed = cost(p.line, c), first = noted.get(c.supplierId) === c.productId;
      return {
        label, item, supplier: sup(c.supplierId), code: c.code, name: c.name, exact: c.match === "same", soldAs: c.unitLabel || "Each",
        packPrice: c.pricePence / 100, total: costed ? costed.goodsPence / 100 : "",
        state: c.productId === on ? (c.match === "same" ? "green" : "amber") : out.has(c.productId) ? "ruled_out" : on === undefined ? "none" : "other",
        link: c.sourceUrl ?? "", note: first ? remarks.get(`${p.lineId}|${c.supplierId}`) ?? "" : "",
      };
    });
  });
}

/**
 * Green: on the order, a sure match. Amber: on the order, but a close match she should check. Red: not on the order.
 * `remarks` is what was written down when each supplier's page was read, per `${line id}|${supplierId}`.
 * `labels` gives the number to show for a line (her form's row number) instead of the list line number.
 */
export function choiceRows(result: SelectResult, cfg: AppConfig, candidatesByLine: Map<string, Candidate[]>,  remarks: Map<string, string> = new Map(), labels?: Map<string, number>, supplierIds?: string[]): Choices {
  // one price column per supplier: the ones named (her form's order), otherwise every supplier that has a price for some line
  const cols = supplierIds?.length ? supplierIds.map((id) => cfg.suppliers.find((s) => s.id === id.trim())).filter((s) => !!s)
    : cfg.suppliers.filter((s) => [...candidatesByLine.values()].some((cs) => cs.some((c) => c.supplierId === s.id)));
  const rows = result.picks.map((p): ChoiceRow => {
    const cands = candidatesByLine.get(p.lineId) ?? [];
    const on = p.status === "ready" && !!p.chosen, c = p.chosen;
    const best = cols.map((s) => bestFor(p.line, cands, s.id));
    const prices = best.map((b, i) => {
      const mine = on && c!.supplierId === cols[i]!.id;
      return mine ? { pounds: c!.goodsPence / 100, sure: c!.match === "same", chosen: true } : b ? { pounds: b.goodsPence / 100, sure: b.match === "same", chosen: false } : undefined;
    });
    const note = (supplierId: string) => remarks.get(`${p.lineId}|${supplierId}`) ?? "";
    const sup = (id: string) => cfg.suppliers.find((s) => s.id === id)?.name ?? id;
    const sellers = best.filter(Boolean).length;
    let light: ChoiceRow["light"], why: string;
    if (on) {
      // another supplier's price that is lower than the one picked: say why it was not taken
      const lower = best.filter((b) => b && b.supplierId !== c!.supplierId && b.goodsPence < c!.goodsPence).sort((a, b) => a!.goodsPence - b!.goodsPence)[0];
      const passed = !lower ? "" : lower.match === "same" ? ` ${sup(lower.supplierId)} is cheaper (${formatGBP(lower.goodsPence)}); this one was chosen by hand.`
        : ` ${sup(lower.supplierId)} looks cheaper (${formatGBP(lower.goodsPence)}) but is a close match, not the exact item${note(lower.supplierId) ? `: ${note(lower.supplierId)}` : "."}`;
      if (c!.match === "same") { light = "green"; why = (sellers === 1 ? `Only ${sup(c!.supplierId)} sells this.` : lower ? "The exact item." : "The exact item at the lowest price.") + passed; }
      else { light = "amber"; why = `${sellers === 1 ? "The only one found" : "Lowest price"}, but a close match, not the exact item. Check it before you order.${note(c!.supplierId) ? ` ${note(c!.supplierId)}` : ""}${passed}`; }
    } else {
      light = "red";
      const near = best.filter(Boolean).sort((a, b) => a!.goodsPence - b!.goodsPence)[0];
      why = p.status === "set_aside" ? "Left off the order for now."
        : c && !p.needsYou.some((x) => x.trigger === "match_unclear" || x.trigger === "no_candidate") ? `Not on the order yet. ${p.needsYou.map((x) => x.text).join(". ")}.`
        : near ? `Not on the order. The nearest is ${near.name} at ${sup(near.supplierId)} (${formatGBP(near.goodsPence)}).${note(near.supplierId) ? ` ${note(near.supplierId)}` : " It may not be what you want."}`
        : `Not on the order. None of the suppliers sells this.${cols.map((s) => note(s.id)).find(Boolean) ? ` ${cols.map((s) => note(s.id)).find(Boolean)}` : ""}`;
    }
    return {
      label: labels?.get(p.lineId) ?? Number(p.lineId), item: p.line.description, need: formatQuantity(p.line.qty), prices,
      boughtFrom: on ? sup(c!.supplierId) : "", code: on ? c!.code : "", total: on ? c!.goodsPence / 100 : "", light, why,
    };
  });
  return { labelHead: labels ? "Form row" : "Line", suppliers: cols.map((s) => s.name), rows };
}

const FILL = { green: "FFC6EFCE", amber: "FFFFEB9C", red: "FFFFC7CE" } as const;
const WORD = { green: "Green: on the order", amber: "Amber: check first", red: "Red: not ordered" } as const;
const solid = (argb: string): ExcelJS.Fill => ({ type: "pattern", pattern: "solid", fgColor: { argb } });

const STATE = { green: "On the order", amber: "On the order: check it", other: "Not chosen", ruled_out: "Ruled out: not the right item", none: "Not on the order: see How we chose" } as const;

/** The appendix tab: every product found, with its link, so nothing is hidden behind the choices. */
export function addFoundTab(ws: ExcelJS.Worksheet, ch: Choices): void {
  ws.addRow(["Everything we found"]).font = { bold: true, size: 14 };
  ws.addRow(["Every product we found for each item, at every supplier, with its web page. The ones on the order are coloured. Prices are without VAT."]);
  ws.addRow([]);
  const head = ws.addRow([ch.labelHead, "Item", "Supplier", "Product code", "Product", "Match", "Sold as", "Price", "Cost for your quantity", "On the order?", "Web page", "Note"]);
  head.font = { bold: true }; head.alignment = { wrapText: true, vertical: "top" };
  head.eachCell((c) => { c.fill = solid("FFEFEFEF"); });
  for (const r of ch.found ?? []) {
    const row = ws.addRow([r.label, r.item, r.supplier, r.code, r.name, !r.code ? "" : r.state === "ruled_out" ? "Different item" : r.exact ? "Exact item" : "Close match", r.soldAs, r.packPrice === "" ? null : r.packPrice, r.total === "" ? null : r.total, STATE[r.state], null, r.note]);
    row.getCell(4).numFmt = "@";
    for (const i of [8, 9]) row.getCell(i).numFmt = GBP;
    const st = row.getCell(10);
    if (r.state === "green" || r.state === "amber") { st.fill = solid(FILL[r.state]); st.font = { bold: true }; }
    else if (r.state === "none") st.fill = solid(FILL.red);
    else st.font = { color: { argb: "FF777777" } };
    if (r.link) { row.getCell(11).value = { text: r.link, hyperlink: r.link }; row.getCell(11).font = { color: { argb: "FF0563C1" }, underline: true }; }
    row.eachCell((c) => { c.alignment = { ...c.alignment, vertical: "top" }; });
    for (const i of [2, 5, 12]) row.getCell(i).alignment = { wrapText: true, vertical: "top" };
  }
  [9, 40, 20, 14, 44, 12, 12, 10, 12, 26, 50, 80].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  ws.views = [{ state: "frozen", ySplit: 4, xSplit: 2 }];
}

/** What she has to do, for the top of the Summary tab: one coloured line per light that has rows. */
export function todo(ch: Choices): { light: ChoiceRow["light"]; argb: string; text: string }[] {
  const n = (l: ChoiceRow["light"]) => ch.rows.filter((r) => r.light === l).length, s = (k: number) => (k === 1 ? "item" : "items");
  const out: { light: ChoiceRow["light"]; argb: string; text: string }[] = [];
  if (n("red")) out.push({ light: "red", argb: FILL.red, text: `${out.length + 1}. Red, ${n("red")} ${s(n("red"))}: not on the order. Read the Why column of the How we chose tab and write your answer beside it.` });
  if (n("amber")) out.push({ light: "amber", argb: FILL.amber, text: `${out.length + 1}. Amber, ${n("amber")} ${s(n("amber"))}: on the order, but a close match. Check each one on the How we chose tab. If one is not right, write what you want instead in the Your answer column.` });
  out.push({ light: "green", argb: FILL.green, text: `${out.length + 1}. Green, ${n("green")} ${s(n("green"))}: the exact item. Nothing to check.` });
  return out;
}

/** The last tab of the order workbook: the whole list with traffic lights, so she can see how each choice was made. */
export function addChoicesTab(ws: ExcelJS.Worksheet, ch: Choices): void {
  ws.addRow(["How we chose"]).font = { bold: true, size: 14 };
  ws.addRow(["Every item on your list, the price at each supplier for the quantity shown, and which one is on the order. Prices are without VAT. Red rows come first, then amber, then green."]);
  for (const [k, text] of [["green", "Green: on the order. The exact item."], ["amber", "Amber: on the order, but a close match. Check it first."], ["red", "Red: not on the order. See why."]] as const) {
    const c = ws.addRow(["", text]).getCell(2); c.fill = solid(FILL[k]); c.font = { bold: true };
  }
  ws.addRow(["", "A price in bold is the one on the order. A price in slanted writing is a close match, not the exact item."]);
  ws.addRow([]);
  const n = ch.suppliers.length;
  const head = ws.addRow([ch.labelHead, "Item", "How many (single items)", ...ch.suppliers, "Order from", "Product code", "Cost", "Traffic light", "Why", "Your answer"]);
  head.font = { bold: true }; head.alignment = { wrapText: true, vertical: "top" };
  head.eachCell((c) => { c.fill = solid("FFEFEFEF"); });
  // work first: red (not on the order), then amber (to check), then green; her own order within each
  const rank = { red: 0, amber: 1, green: 2 } as const;
  for (const r of [...ch.rows].sort((a, b) => rank[a.light] - rank[b.light])) {
    const row = ws.addRow([r.label, r.item, /^\d+$/.test(r.need) ? Number(r.need) : r.need, ...r.prices.map((p) => (p ? p.pounds : "none")), r.boughtFrom, r.code, r.total === "" ? null : r.total, WORD[r.light], r.why]);
    r.prices.forEach((p, i) => {
      const c = row.getCell(4 + i);
      c.alignment = { horizontal: "right", vertical: "top" };
      if (!p) { c.font = { color: { argb: "FF999999" } }; return; }
      c.numFmt = GBP;
      if (p.chosen) { c.fill = solid(FILL[r.light]); c.font = { bold: true }; } else if (!p.sure) c.font = { italic: true };
    });
    row.getCell(5 + n).numFmt = "@";
    if (r.total !== "") row.getCell(6 + n).numFmt = GBP;
    const light = row.getCell(7 + n); light.fill = solid(FILL[r.light]); light.font = { bold: true };
    if (r.light !== "green") row.getCell(9 + n).fill = solid("FFFFFFCC"); // somewhere to write back
    row.getCell(2).alignment = row.getCell(8 + n).alignment = { wrapText: true, vertical: "top" };
    for (const i of [1, 3, 4 + n, 5 + n, 6 + n, 7 + n]) row.getCell(i).alignment = { ...row.getCell(i).alignment, vertical: "top" };
  }
  [9, 40, 9, ...ch.suppliers.map(() => 11), 16, 13, 10, 19, 80, 40].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  ws.views = [{ state: "frozen", ySplit: 8, xSplit: 2 }];
}
