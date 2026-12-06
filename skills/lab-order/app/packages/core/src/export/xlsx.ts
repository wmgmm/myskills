import ExcelJS from "exceljs";
import type { FinanceLayout } from "../config.js";
import type { OrderSheet } from "./model.js";
import { ukDate } from "../dates.js";
import { addChoicesTab, addFoundTab, todo, type Choices } from "./choices.js";

export const GBP = '"£"#,##0.00';
const MONEY_KEYS = new Set(["unitPrice", "lineTotal"]);

/** Excel tab names: max 31 chars, no []:*?/\ and unique. */
export function tabName(name: string, used: Set<string>): string {
  const base = name.replace(/[[\]:*?/\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 31) || "Sheet";
  let n = base, i = 2;
  while (used.has(n.toLowerCase())) { const suf = ` (${i++})`; n = base.slice(0, 31 - suf.length) + suf; }
  used.add(n.toLowerCase());
  return n;
}

function money(cell: ExcelJS.Cell, pounds: number) {
  cell.value = pounds;
  cell.numFmt = GBP;
  cell.alignment = { horizontal: "right" };
}

/** A live formula with its worked-out value, so the sheet recalculates when she changes a quantity. */
function calc(cell: ExcelJS.Cell, formula: string, pounds: number) {
  cell.value = { formula, result: pounds };
  cell.numFmt = GBP;
  cell.alignment = { horizontal: "right" };
}
const col = (n: number) => { let x = ""; for (let i = n; i > 0; i = Math.floor((i - 1) / 26)) x = String.fromCharCode(65 + ((i - 1) % 26)) + x; return x; };

/** Final order sheet: a Summary tab, every line on one tab, one requisition tab per supplier and, when `choices` is given, a last tab showing how each line was chosen. */
export async function orderSheetXlsx(sheet: OrderSheet, layout: FinanceLayout, choices?: Choices): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Lab Orders";
  const used = new Set<string>();

  const sum = wb.addWorksheet(tabName("Summary", used));
  sum.addRow([`Order summary: ${sheet.listName}`]).font = { bold: true, size: 14 };
  sum.addRow([`${ukDate(sheet.requisitionDate)}. ${sheet.readyCount} items are on the order. ${sheet.needsYouCount ? `${sheet.needsYouCount} are not: we need your help with those. ` : ""}Prices are without VAT unless it says so.`]);
  if (choices) {
    // what she has to do, before any figures: the red and amber rows are at the top of the "How we chose" tab
    sum.addRow([]);
    sum.addRow(["What to do"]).font = { bold: true };
    const steps = todo(choices);
    for (const t of steps) { const c = sum.addRow([t.text]).getCell(1); c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: t.argb } }; c.font = { bold: t.light !== "green" }; }
    const tabs = sheet.requisitions.map((r) => r.supplier.name).join(" and ");
    if (tabs) sum.addRow([`${steps.length + 1}. Type how many you want in the Quantity column on the ${tabs} tab${sheet.requisitions.length > 1 ? "s" : ""}. Put 0 for anything you do not want. The totals change by themselves.`]);
    sum.addRow([`${steps.length + (tabs ? 2 : 1)}. Fill in the account number and the "Required by" date on ${sheet.requisitions.length > 1 ? "those tabs" : "that tab"}, then send this file back. Nothing has been ordered yet.`]);
    // a quantity above 1 that she did not type: say what it stands for, so she does not read it as a number of packs
    for (const r of sheet.requisitions) for (const l of r.lines) {
      const c = l.pick.chosen!;
      if (c.packs > 1 && c.match !== "same") sum.addRow([`On the ${r.supplier.name} tab, ${c.packs} x ${c.name} makes ONE of your "${l.pick.line.description}". For two, type ${c.packs * 2}.`]);
    }
    if (choices.extra?.length) {
      sum.addRow([]);
      sum.addRow(["Please also note"]).font = { bold: true };
      for (const t of choices.extra) sum.addRow([t]);
    }
    sum.eachRow((r) => { r.getCell(1).alignment = { wrapText: true, vertical: "top" }; });
  }
  sum.addRow([]);
  const sh = sum.addRow(["Supplier", "Items", "Goods", "Delivery", "Hazardous surcharge", "VAT", "Grand total"]);
  sh.font = { bold: true };
  const sumRows = sheet.requisitions.map((r) => {
    const row = sum.addRow([r.supplier.name, r.lines.length]);
    [r.footer.goodsPence, r.footer.deliveryPence, r.footer.surchargePence, r.footer.vatPence, r.footer.totalPence]
      .forEach((p, i) => money(row.getCell(3 + i), p / 100));
    return row;
  });
  // a supplier that was compared but has nothing on the order is still listed, so she can see it was not forgotten
  for (const name of choices?.suppliers ?? []) {
    if (sheet.requisitions.some((r) => r.supplier.name === name)) continue;
    const row = sum.addRow([name, 0, "NOTHING TO ORDER"]);
    row.getCell(3).font = { bold: true };
  }
  const tot = (k: keyof OrderSheet["requisitions"][number]["footer"]) => sheet.requisitions.reduce((a, r) => a + r.footer[k], 0) / 100;
  const tr = sum.addRow(["Total", sheet.requisitions.reduce((a, r) => a + r.lines.length, 0)]);
  tr.font = { bold: true };
  if (sumRows.length) tr.getCell(2).value = { formula: `SUM(B${sumRows[0]!.number}:B${sumRows[sumRows.length - 1]!.number})`, result: Number(tr.getCell(2).value) };
  (["goodsPence", "deliveryPence", "surchargePence", "vatPence", "totalPence"] as const).forEach((k, i) => {
    if (sumRows.length) calc(tr.getCell(3 + i), `SUM(${col(3 + i)}${sumRows[0]!.number}:${col(3 + i)}${sumRows[sumRows.length - 1]!.number})`, tot(k)); else money(tr.getCell(3 + i), tot(k));
  });
  sum.addRow([]);
  sum.addRow(["Spend by budget code (goods ex VAT)"]).font = { bold: true };
  const bh = sum.addRow(["Budget code", "Name", "Goods"]);
  bh.font = { bold: true };
  for (const b of sheet.byBudget) {
    const c = sum.addRow([b.code, b.name]).getCell(3);
    // one budget code: it is simply the goods total, so let it follow a changed quantity
    if (sheet.byBudget.length === 1 && sumRows.length) calc(c, `C${tr.number}`, b.goodsPence / 100); else money(c, b.goodsPence / 100);
  }
  sum.getColumn(1).width = choices ? 84 : 34;
  for (let c = 2; c <= 7; c++) sum.getColumn(c).width = 16;
  sh.alignment = { wrapText: true, vertical: "top" };

  // every line on one tab, grouped by supplier, for reading the whole order at a glance
  const all = wb.addWorksheet(tabName("All items", used));
  const ALL_COLS: [string, string, number][] = [
    ["supplier", "Supplier", 22], ["description", "Product description", 52], ["productCode", "Product code", 18],
    ["quantity", "Quantity (set on the supplier tab)", 14], ["unitOfIssue", "Pack size", 12], ["unitPrice", "Unit price ex VAT (£)", 14],
    ["lineTotal", "Line total ex VAT (£)", 14], ["requested", "Your list said", 36], ["checkedOn", "Price checked", 14],
    ["sourceUrl", "Product page (to check)", 60],
  ];
  const ah = all.addRow(ALL_COLS.map((c) => c[1]));
  ah.font = { bold: true };
  ah.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFEFEF" } }; });
  all.views = [{ state: "frozen", ySplit: 1 }];
  const allRow = new Map<object, ExcelJS.Row>();
  const aq = ALL_COLS.findIndex(([k]) => k === "quantity") + 1, au = ALL_COLS.findIndex(([k]) => k === "unitPrice") + 1;
  for (const r of sheet.requisitions) {
    for (const l of r.lines) {
      const row = all.addRow(ALL_COLS.map(([k]) => (k === "supplier" ? r.supplier.name : l.values[k] ?? "")));
      allRow.set(l, row);
      ALL_COLS.forEach(([k], i) => {
        const cell = row.getCell(i + 1);
        if (MONEY_KEYS.has(k)) money(cell, Number(l.values[k]));
        if (k === "lineTotal") calc(cell, `${col(aq)}${row.number}*${col(au)}${row.number}`, Number(l.values[k]));
        if (k === "productCode") cell.numFmt = "@";
        const v = l.values[k];
        if (k === "sourceUrl" && typeof v === "string" && /^https?:\/\//i.test(v)) {
          cell.value = { text: v, hyperlink: v };
          cell.font = { color: { argb: "FF0B57D0" }, underline: true };
        }
      });
    }
  }
  const ti = ALL_COLS.findIndex(([k]) => k === "lineTotal");
  const at = all.addRow([]);
  at.getCell(ti).value = "Goods total";
  at.font = { bold: true };
  if (at.number > 2) calc(at.getCell(ti + 1), `SUM(${col(ti + 1)}2:${col(ti + 1)}${at.number - 1})`, tot("goodsPence")); else money(at.getCell(ti + 1), tot("goodsPence"));
  ALL_COLS.forEach(([, , w], i) => { all.getColumn(i + 1).width = w; });

  sheet.requisitions.forEach((r, ri) => {
    const ws = wb.addWorksheet(tabName(r.supplier.name, used));
    const qi = layout.columns.findIndex((c) => c.key === "quantity") + 1, ui = layout.columns.findIndex((c) => c.key === "unitPrice") + 1, li = layout.columns.findIndex((c) => c.key === "lineTotal") + 1;
    let first = 0, last = 0;
    for (const h of layout.header) {
      const row = ws.addRow([h.label, r.header[h.key] ?? ""]);
      row.getCell(1).font = { bold: true };
    }
    ws.addRow([]);
    const head = ws.addRow(layout.columns.map((c) => c.label));
    head.font = { bold: true };
    head.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEFEFEF" } }; });
    for (const l of r.lines) {
      const row = ws.addRow(layout.columns.map((c) => l.values[c.key] ?? ""));
      layout.columns.forEach((c, i) => { if (MONEY_KEYS.has(c.key)) money(row.getCell(i + 1), Number(l.values[c.key])); });
      if (qi && ui && li) calc(row.getCell(li), `${col(qi)}${row.number}*${col(ui)}${row.number}`, Number(l.values.lineTotal));
      first ||= row.number; last = row.number;
      // the All items tab reads the quantity from here, so there is one place to type it
      const mirror = allRow.get(l);
      if (qi && mirror) mirror.getCell(aq).value = { formula: `'${ws.name.replace(/'/g, "''")}'!${col(qi)}${row.number}`, result: Number(l.values.quantity) };
      const codeIdx = layout.columns.findIndex((c) => c.key === "productCode");
      if (codeIdx >= 0) row.getCell(codeIdx + 1).numFmt = "@";
      layout.columns.forEach((c, i) => {
        const v = l.values[c.key];
        if (c.key === "sourceUrl" && typeof v === "string" && /^https?:\/\//i.test(v)) {
          row.getCell(i + 1).value = { text: v, hyperlink: v };
          row.getCell(i + 1).font = { color: { argb: "FF0B57D0" }, underline: true };
        }
      });
    }
    ws.addRow([]);
    // totals sit under the line-total column, whatever comes after it
    const totalIdx = layout.columns.findIndex((c) => c.key === "lineTotal");
    const labelCol = Math.max(1, totalIdx >= 0 ? totalIdx : layout.columns.length - 1);
    const foot: [string, number][] = [
      ["Goods total", r.footer.goodsPence], [r.deliveryUnknown ? "Delivery (not known, ask supplier)" : "Delivery", r.footer.deliveryPence], [r.surchargeUnknown ? "Hazardous surcharge (not known, ask supplier)" : "Hazardous surcharge", r.footer.surchargePence],
      ["VAT", r.footer.vatPence], ["Grand total", r.footer.totalPence],
    ];
    const at: string[] = [];
    const f = r.footer, d = r.supplier.delivery, net = f.goodsPence + f.deliveryPence + f.surchargePence;
    foot.forEach(([label, p], i) => {
      const row = ws.addRow([]);
      row.getCell(labelCol).value = label;
      row.getCell(labelCol).font = { bold: true };
      const cell = row.getCell(labelCol + 1);
      at.push(cell.address);
      // live sums where the sheet's own arithmetic gives the same answer as the rules; a typed figure otherwise (mixed VAT codes, hazardous carriage)
      const formula = !(li && first) ? undefined
        : i === 0 ? `SUM(${col(li)}${first}:${col(li)}${last})`
        : i === 1 && d.freeOverPence !== null && !r.deliveryUnknown && f.surchargePence === 0 && (f.goodsPence >= d.freeOverPence ? 0 : d.chargePence) === p ? `IF(${at[0]}=0,0,IF(${at[0]}>=${d.freeOverPence / 100},0,${d.chargePence / 100}))`
        : i === 3 && Math.round(net * 0.2) === p ? `ROUND((${at[0]}+${at[1]}+${at[2]})*0.2,2)`
        : i === 4 ? `SUM(${at[0]}:${at[3]})` : undefined;
      if (formula) calc(cell, formula, p / 100); else money(cell, p / 100);
    });
    // the item count is the lines still wanted: it falls when she puts 0 against one
    if (qi && first) sumRows[ri]!.getCell(2).value = { formula: `COUNTIF('${ws.name.replace(/'/g, "''")}'!${col(qi)}${first}:${col(qi)}${last},">0")`, result: r.lines.length };
    // the Summary tab reads this tab's totals, so it follows any change made here
    const tab = `'${ws.name.replace(/'/g, "''")}'!`;
    at.forEach((a, i) => calc(sumRows[ri]!.getCell(3 + i), `${tab}${a}`, [f.goodsPence, f.deliveryPence, f.surchargePence, f.vatPence, f.totalPence][i]! / 100));
    ws.getColumn(1).width = 24;
    ws.views = [{ state: "frozen", ySplit: head.number }];
    layout.columns.forEach((c, i) => {
      const w = c.key === "description" ? 52 : c.key === "productCode" ? 22 : c.key === "sourceUrl" ? 60 : c.key === "requested" ? 46 : Math.max(12, c.label.length + 2);
      ws.getColumn(i + 1).width = Math.max(ws.getColumn(i + 1).width ?? 0, w);
    });
  });
  if (choices) addChoicesTab(wb.addWorksheet(tabName("How we chose", used)), choices);
  if (choices?.found) addFoundTab(wb.addWorksheet(tabName("Everything we found", used)), choices);
  if (choices) {
    // reading order for her: what to do, how it was chosen, the order tabs, then the reference tabs
    const want = ["Summary", "How we chose", ...wb.worksheets.map((w) => w.name).filter((n) => !["Summary", "How we chose", "Everything we found", "All items"].includes(n)), "Everything we found", "All items"];
    wb.worksheets.forEach((w) => { (w as unknown as { orderNo: number }).orderNo = want.indexOf(w.name); }); // exceljs writes tabs in orderNo order
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
