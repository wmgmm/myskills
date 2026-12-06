import ExcelJS from "exceljs";
import JSZip from "jszip";
import type { DB } from "../catalogue/db.js";
import { upsertProduct, allOffers } from "../catalogue/products.js";
import type { AppConfig, Supplier } from "../config.js";
import { slug, itemKey, packCountIn } from "../match.js";
import { unitLabel } from "../catalogue/addCsv.js";
import { parsePence } from "../money.js";
import { ukDate } from "../dates.js";
import { cost } from "../rules/cost.js";
import type { Candidate, CostedCandidate } from "../rules/types.js";
import type { IsoDate, LineItem } from "../types.js";
import { GBP } from "./xlsx.js";

/**
 * A "comparison form": the technician's own sheet with an item column and, per supplier, three columns
 * headed "supplier N", "supplier N code", "supplier N price" (plus, optionally, lower price / quantity / final price / total).
 * The form is read to make the shopping list, and a COPY of it is filled in with what was found. The original is never written.
 */
export interface FormGroup { n: number; nameCol: number; codeCol: number; priceCol: number; /** the supplier name she typed most often in this group, if any */ label: string }
export interface FormRow { row: number; item: string; qty: string; cells: { name: string; code: string; price: string }[] }
export interface Form {
  sheet: string; headerRow: number; itemCol: number;
  qtyCol?: number | undefined; lowerCol?: number | undefined; finalCol?: number | undefined; totalCol?: number | undefined;
  groups: FormGroup[]; rows: FormRow[];
}

function cellText(v: ExcelJS.CellValue): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((r) => r.text).join("");
    if ("result" in v) return cellText(v.result as ExcelJS.CellValue);
    if ("formula" in v) return ""; // a formula with no stored result
    if ("text" in v) return String(v.text);
    return "";
  }
  return String(v);
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
const ITEM = /^(equipment|item|items|description|product|name|item description)$/;
const NOT_FOUND = /^not\s*found$/i;
/** a supplier-name cell that is really a placeholder ("B", "C", "x1") */
const placeholder = (s: string) => s.trim().length <= 2;

function readSheet(ws: ExcelJS.Worksheet): Form | undefined {
  for (let r = 1; r <= Math.min(ws.rowCount, 20); r++) {
    const head: string[] = [];
    ws.getRow(r).eachCell({ includeEmpty: false }, (c, col) => { head[col] = norm(cellText(c.value)); });
    const col = (re: RegExp) => { const i = head.findIndex((h) => h !== undefined && re.test(h)); return i > 0 ? i : undefined; };
    const itemCol = col(ITEM);
    const groups: FormGroup[] = [];
    head.forEach((h, i) => {
      const m = h === undefined ? null : /^supplier (\d+)$/.exec(h);
      if (!m) return;
      const codeCol = col(new RegExp(`^supplier ${m[1]} code$`)), priceCol = col(new RegExp(`^supplier ${m[1]} price$`));
      if (codeCol && priceCol) groups.push({ n: Number(m[1]), nameCol: i, codeCol, priceCol, label: "" });
    });
    if (!itemCol || !groups.length) continue;
    groups.sort((a, b) => a.n - b.n);
    const qtyCol = col(/^(quantity|qty)$/);
    const rows: FormRow[] = [];
    for (let x = r + 1; x <= ws.rowCount; x++) {
      const row = ws.getRow(x);
      const text = (c: number | undefined) => (c ? cellText(row.getCell(c).value).trim() : "");
      const item = text(itemCol).replace(/\s+/g, " ");
      if (!item) continue;
      rows.push({ row: x, item, qty: text(qtyCol), cells: groups.map((g) => ({ name: text(g.nameCol), code: text(g.codeCol), price: text(g.priceCol) })) });
    }
    groups.forEach((g, gi) => {
      const seen = new Map<string, number>();
      for (const fr of rows) { const n = fr.cells[gi]!.name; if (!placeholder(n)) seen.set(n, (seen.get(n) ?? 0) + 1); }
      g.label = [...seen.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "";
    });
    return { sheet: ws.name, headerRow: r, itemCol, qtyCol, lowerCol: col(/\b(lower|lowest|cheapest|best) price\b/), finalCol: col(/^final price$/), totalCol: col(/^total( cost| price)?$/), groups, rows };
  }
  return undefined;
}

/** The first sheet that is a comparison form, or undefined when the workbook isn't one. */
export async function readForm(data: Buffer | ArrayBuffer): Promise<Form | undefined> {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(data as ArrayBuffer);
  for (const ws of wb.worksheets) { const f = readSheet(ws); if (f) return f; }
  return undefined;
}

function editDistance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0]![j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length]![b.length]!;
}

/**
 * Which supplier each "supplier N" group is. `ids` (in group order) wins; otherwise the name she typed in the column is matched
 * to a supplier, allowing a couple of typos. A group that can't be told is undefined.
 */
export function formSuppliers(form: Form, cfg: AppConfig, ids?: string[]): (Supplier | undefined)[] {
  const letters = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
  const byLabel = (label: string) => { const want = letters(label); return want ? cfg.suppliers.find((s) => [s.name, s.id].some((n) => editDistance(letters(n), want) <= 2)) : undefined; };
  return form.groups.map((g, i) => {
    const id = ids?.[i]?.trim();
    if (id) {
      const s = cfg.suppliers.find((x) => x.id === id);
      if (!s) throw new Error(`Unknown supplier "${id}". Suppliers: ${cfg.suppliers.map((x) => x.id).join(", ")}`);
      const typed = byLabel(g.label);
      if (typed && typed.id !== s.id) throw new Error(`The form's supplier ${g.n} column says "${g.label}" (${typed.name}), not ${s.name}. Check the order of --suppliers.`);
      if (ids!.findIndex((x) => x.trim() === id) !== i) throw new Error(`Supplier "${id}" is named twice in --suppliers.`);
      return s;
    }
    return byLabel(g.label);
  });
}

function linesMatch(form: Form, lines: LineItem[]): void {
  if (form.rows.length !== lines.length) throw new Error(`The form has ${form.rows.length} item rows but the list has ${lines.length} lines. Keep one list line per form row, in the same order.`);
}

export interface SeedResult { kept: number; bySupplier: Map<string, number>; skipped: { row: number; message: string }[] }

/**
 * Prices she already typed on the form (a code and a price for a known supplier) go into the catalogue as that line's own
 * product, dated today, so they are compared like any other price and that supplier isn't browsed again for the line.
 */
export function seedFormPrices(db: DB, form: Form, lines: LineItem[], suppliers: (Supplier | undefined)[], today: IsoDate): SeedResult {
  linesMatch(form, lines);
  const out: SeedResult = { kept: 0, bySupplier: new Map(), skipped: [] };
  // a product already read from the supplier's own page (it has a link) is better evidence than her typing: never overwrite it
  // (she typed its code on this row, so it is still tied to the row as a sure match)
  const fromSite = new Map(allOffers(db).filter((o) => o.pageUrl || o.sourceUrl).map((o) => [`${o.supplierId}|${o.productCode}`, o.productId]));
  const tie = db.prepare(`INSERT INTO match_groups (group_key, product_id, confidence, confirmed) VALUES (?, ?, 'same', 1)
    ON CONFLICT(group_key, product_id) DO UPDATE SET confidence = 'same', confirmed = 1`);
  db.transaction(() => form.rows.forEach((fr, i) => fr.cells.forEach((c, gi) => {
    const sup = suppliers[gi];
    if (!sup || !c.code || !c.price || NOT_FOUND.test(c.code) || NOT_FOUND.test(c.price)) return;
    const known = fromSite.get(`${sup.id}|${c.code}`);
    if (known !== undefined) { tie.run(slug(lines[i]!.description), known); out.kept++; out.bySupplier.set(sup.name, (out.bySupplier.get(sup.name) ?? 0) + 1); return; }
    let pricePence;
    try { pricePence = parsePence(Number(c.price).toFixed(2)); } catch { out.skipped.push({ row: fr.row, message: `price "${c.price}" is not a number` }); return; }
    if (!(pricePence > 0)) { out.skipped.push({ row: fr.row, message: `price "${c.price}" is not a price` }); return; }
    if (!new RegExp(sup.productCodePattern).test(c.code)) { out.skipped.push({ row: fr.row, message: `code "${c.code}" does not look like a ${sup.name} code` }); return; }
    upsertProduct(db, {
      // her price is for the row as she describes it: one item, or the whole pack when the row names one
      supplierId: sup.id, productCode: c.code, name: fr.item, itemKey: slug(lines[i]!.description), pack: { milli: packCountIn(fr.item) * 1000, dim: "count" }, unitLabel: unitLabel(packCountIn(fr.item) * 1000, "count"),
      price: { pricePence, vatCode: "S", stock: "unknown", leadTimeDays: sup.defaultLeadTimeDays, seenAt: today },
    });
    out.kept++; out.bySupplier.set(sup.name, (out.bySupplier.get(sup.name) ?? 0) + 1);
  })))();
  return out;
}

/** The option to show for a line at one supplier: a sure match before an unsure one, then the cheapest for her quantity. */
export function bestFor(line: LineItem, candidates: Candidate[], supplierId: string): CostedCandidate | undefined {
  const rank = { same: 0, check: 1, unsure: 2 } as const;
  return candidates.filter((c) => c.supplierId === supplierId && !c.discontinued)
    .map((c) => cost(line, c)).filter((c): c is CostedCandidate => !!c)
    .sort((a, b) => rank[a.match] - rank[b.match] || a.goodsPence - b.goodsPence)[0];
}

export interface FillResult {
  data: Buffer;
  /** per supplier group: cells filled, of which "check this", rows with nothing found, rows not looked up yet, rows left as she typed them */
  groups: { supplier: string; filled: number; check: number; notFound: number; notChecked: number; kept: number }[];
  /** rows where her own typing was left alone although something else was found */
  leftAsTyped: { row: number; supplier: string; found: string }[];
  /** rows whose item text no longer reads like the list line in the same position: a sign the list and the form are out of step */
  differs: { row: number; form: string; list: string }[];
}

/**
 * exceljs draws every note in Excel's small default box (about 2 columns by 4 rows), which hides most of a six-line note.
 * Make each box about 7 columns by 12 rows, so the whole note shows when she hovers over the cell.
 */
async function roomyNotes(xlsx: Buffer): Promise<Buffer> {
  const zip = await JSZip.loadAsync(xlsx);
  const files = Object.keys(zip.files).filter((f) => /^xl\/drawings\/vmlDrawing\d+\.vml$/.test(f));
  if (!files.length) return xlsx;
  for (const f of files) {
    const vml = (await zip.file(f)!.async("string"))
      .replace(/width:97\.8pt;height:59\.1pt/g, "width:380pt;height:170pt")
      .replace(/<x:Anchor>([^<]+)<\/x:Anchor>/g, (_all, a: string) => {
        const n = a.split(",").map((x) => Number(x.trim()));
        if (n.length !== 8 || n.some((x) => !Number.isFinite(x))) return `<x:Anchor>${a}</x:Anchor>`;
        n[4] = n[0]! + 7; n[6] = n[2]! + 12; // right column and bottom row of the box
        return `<x:Anchor>${n.join(", ")}</x:Anchor>`;
      })
      .replace(/<x:SizeWithCells\/>/g, "");
    zip.file(f, vml);
  }
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

/** exceljs shares one style object between every cell that had the same style in the file: copy it before changing a cell's look. */
function ownStyle(...cells: ExcelJS.Cell[]): void {
  for (const c of cells) c.style = JSON.parse(JSON.stringify(c.style ?? {})) as Partial<ExcelJS.Style>;
}

// the same traffic lights as the order workbook's "How we chose" tab
const GREEN: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFC6EFCE" } }; // on the order, the exact item
const AMBER: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFEB9C" } }; // a close match: check it
const RED: ExcelJS.Fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFC7CE" } }; // not found / not on the order
const letter = (col: number) => { let s = ""; for (let n = col; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };

/**
 * Fill a copy of the form. Per row and supplier group: supplier name, product code and the price ex VAT for one pack.
 * Cells she filled herself are never changed; "not found" is written only where the supplier's site was actually searched.
 * `lookedUp` holds `${canonical item key}|${supplierId}` -> lookup status for searches done.
 */
export async function fillForm(
  original: Buffer | ArrayBuffer, lines: LineItem[], candidatesByLine: Map<string, Candidate[]>, suppliers: (Supplier | undefined)[],
  lookedUp: Map<string, string>,
  /** what the person (or agent) who read the supplier's page wrote about it, per `${line id}|${supplierId}`: shown in the price cell's note */
  remarks: Map<string, string> = new Map(),
  /**
   * The product on the order for each line id (undefined = the line is not on the order). When given, the form follows the order:
   * the chosen price is green (exact item) or amber (close match), a close match that was not chosen is only slanted,
   * and "the lower price" is the price on the order.
   */
  ordered?: Map<string, number | undefined>,
): Promise<FillResult> {
  const form = await readForm(original);
  if (!form) throw new Error("This workbook is not a comparison form (no \"supplier 1 / supplier 1 code / supplier 1 price\" headings).");
  linesMatch(form, lines);
  const missing = form.groups.filter((_, i) => !suppliers[i]).map((g) => `supplier ${g.n}`);
  if (missing.length) throw new Error(`Can't tell which supplier ${missing.join(", ")} is. Name them in order with --suppliers.`);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(original as ArrayBuffer);
  const ws = wb.getWorksheet(form.sheet)!;
  const res: FillResult = { data: Buffer.alloc(0), groups: form.groups.map((_, i) => ({ supplier: suppliers[i]!.name, filled: 0, check: 0, notFound: 0, notChecked: 0, kept: 0 })), leftAsTyped: [], differs: [] };

  // a web link per supplier, in new columns to the right of her own, so she can open each product page with one click
  const linkCol = ws.columnCount + 2;
  const link = (row: ExcelJS.Row, gi: number, url: string | undefined) => {
    if (!url) return;
    const c = row.getCell(linkCol + gi);
    c.value = { text: url, hyperlink: url }; c.font = { color: { argb: "FF0563C1" }, underline: true };
  };
  const head = ws.getRow(form.headerRow);
  form.groups.forEach((g, gi) => {
    const c = head.getCell(linkCol + gi);
    c.value = `${suppliers[gi]!.name} web link`; c.style = JSON.parse(JSON.stringify(head.getCell(g.nameCol).style ?? {})) as Partial<ExcelJS.Style>;
    ws.getColumn(linkCol + gi).width = 58;
    // wide enough to read the supplier's name, the code and the price without dragging columns
    const atLeast = (col: number, w: number) => { const x = ws.getColumn(col); if ((x.width ?? 0) < w) x.width = w; };
    atLeast(g.nameCol, Math.min(suppliers[gi]!.name.length + 2, 36)); atLeast(g.codeCol, 13); atLeast(g.priceCol, 13);
  });
  // colour key, in the empty row above the headings when there is one (otherwise under the last row)
  const above = form.headerRow > 1 && ws.getRow(form.headerRow - 1).actualCellCount === 0;
  const keyRow = ws.getRow(above ? form.headerRow - 1 : (form.rows[form.rows.length - 1]?.row ?? form.headerRow) + 2);
  const key = (col: number, text: string, fill: ExcelJS.Fill) => { const c = keyRow.getCell(col); c.value = text; c.fill = fill; c.font = { bold: true }; };
  const g0 = form.groups[0]!;
  if (ordered) {
    key(form.itemCol, "Green = on the order. The exact item.", GREEN);
    key(g0.nameCol, "Amber = on the order, but a close match. Check it.", AMBER);
    key(g0.codeCol, "Red = not found, or not on the order", RED);
    keyRow.getCell(form.itemCol > 1 ? form.itemCol - 1 : g0.priceCol).value = "A slanted price is a close match we did not choose. A plain price is the exact item, but not the one on the order. Orange cells are your own. Hover over a price to see what it is. Web links are far right. A blank Quantity counts as 1. Type quantities in the order file, not here.";
  } else {
    key(form.itemCol, "Amber = close match. Please check it.", AMBER);
    key(g0.nameCol, "Red = not found", RED);
    keyRow.getCell(g0.priceCol).value = "Hover over a price to see what it is. Web links are on the right.";
  }
  keyRow.height = 46;
  keyRow.eachCell((c, n) => { c.alignment = { wrapText: n < form.itemCol || (c.fill?.type === "pattern" && (c.fill as ExcelJS.FillPattern).pattern === "solid"), vertical: "top" }; });
  ws.views = [{ state: "frozen", ySplit: form.headerRow }];

  form.rows.forEach((fr, i) => {
    const units = packCountIn(fr.item);
    // prices on the form are for ONE of the row (her Quantity multiplies them in the final-price column), so cost one row's worth
    const line: LineItem = { ...lines[i]!, qty: { milli: units * 1000, dim: "count" } }, row = ws.getRow(fr.row);
    if (itemKey(slug(fr.item)) !== itemKey(slug(line.description))) res.differs.push({ row: fr.row, form: fr.item, list: line.description });
    const prices: { pounds: number; check: boolean }[] = [];
    const cands = candidatesByLine.get(line.id) ?? [];
    const pickId = ordered?.get(line.id), picked = pickId === undefined ? undefined : cands.find((c) => c.productId === pickId);
    /** the price cell that is on the order, and whether it is a close match */
    let onOrder: { ref: string; pounds: number; check: boolean } | undefined;
    form.groups.forEach((g, gi) => {
      const sup = suppliers[gi]!, typed = fr.cells[gi]!, stats = res.groups[gi]!;
      const nameCell = row.getCell(g.nameCol), codeCell = row.getCell(g.codeCol), priceCell = row.getCell(g.priceCol);
      const blank = !typed.code && !typed.price;
      /** she wrote "not found" herself: fill it only if the item is found now, and say so */
      const herNotFound = !blank && [typed.code, typed.price].every((x) => !x || NOT_FOUND.test(x));
      const mine = picked?.supplierId === sup.id; // this supplier's product is the one on the order
      const best = (mine ? cost(line, picked!) : undefined) ?? bestFor(line, cands, sup.id);
      const ref = `${letter(g.priceCol)}${fr.row}`;
      if (!blank && !herNotFound) {
        stats.kept++;
        if (Number(typed.price) > 0) prices.push({ pounds: Number(typed.price), check: false });
        if (best && (best.code !== typed.code || best.goodsPence !== Math.round(Number(typed.price) * 100))) {
          res.leftAsTyped.push({ row: fr.row, supplier: sup.name, found: `${best.code} £${(best.goodsPence / 100).toFixed(2)}` });
          // her figure stays, but say what was found so the cell is not a mystery beside the order
          if (!priceCell.note) priceCell.note = `You typed this. We left it as it is.\n${sup.name} sells ${best.name} (${best.code}) at £${(best.goodsPence / 100).toFixed(2)}${best.match === "same" ? "" : ", a close match"}.\nIs your figure a price?${best.sourceUrl ? `\n${best.sourceUrl}` : ""}`;
        } else if (!best && !typed.code && !priceCell.note) priceCell.note = "You typed this. We left it as it is. It has no product code, so it is not used on the order.";
        if (!typed.name) nameCell.value = sup.name; // she left the supplier blank; a note there ("x1") is left alone
        if (mine && Number(typed.price) > 0) { ownStyle(codeCell, priceCell); codeCell.fill = priceCell.fill = GREEN; onOrder = { ref, pounds: Number(typed.price), check: false }; }
        // a link only to a page that was actually read: her own code's page, or (where she typed a figure with no code) the product found
        if (best && (best.code === typed.code || !typed.code)) link(row, gi, best.sourceUrl);
        return;
      }
      if (best) {
        if (/^[a-z]?$/i.test(typed.name)) nameCell.value = sup.name; // blank or a one-letter stand-in ("B"); any other note is hers
        const packOdd = best.pack.dim === "count" && best.pack.milli !== units * 1000; // sold in a different count from the row (singles for a pack row, a pack for a single)
        const each = `£${(best.pricePence / 100).toFixed(2)}`;
        const check = best.match !== "same" || packOdd || herNotFound;
        ownStyle(codeCell, priceCell);
        codeCell.value = best.code; codeCell.numFmt = "@";
        priceCell.value = best.goodsPence / 100; priceCell.numFmt = GBP;
        // with an order to follow, colour is kept for what is on it; other close matches are slanted
        codeCell.fill = priceCell.fill = ordered ? (mine ? (check ? AMBER : GREEN) : { type: "pattern", pattern: "none" }) : check ? AMBER : { type: "pattern", pattern: "none" };
        if (ordered && check && !mine) codeCell.font = priceCell.font = { ...priceCell.font, italic: true };
        if (mine) onOrder = { ref, pounds: best.goodsPence / 100, check };
        const remark = remarks.get(`${lines[i]!.id}|${sup.id}`);
        priceCell.note = [
          best.name, remark ? `Note: ${remark}` : "", best.packs > 1 ? `Price is for: ${best.packs} ${packOdd && best.pack.milli !== 1000 ? `x ${best.unitLabel}` : "singles"} at ${each} each` : `Price is for: ${best.unitLabel === "Each" || !best.unitLabel ? "one" : best.unitLabel}`, `Ex VAT, checked ${ukDate(best.seenAt)}`,
          best.match !== "same" ? "CHECK: may not be exactly the same item" : "",
          packOdd ? `CHECK: sold as ${best.unitLabel || "singles"}; this row is ${units === 1 ? "one item" : `a pack of ${units}`}` : "",
          herNotFound ? "CHECK: you had \"not found\" here" : "", best.stock === "out" ? "Out of stock when checked" : "", best.sourceUrl ?? "",
        ].filter(Boolean).join("\n");
        link(row, gi, best.sourceUrl);
        prices.push({ pounds: best.goodsPence / 100, check });
        stats.filled++; if (check) stats.check++;
        return;
      }
      if (herNotFound) { stats.kept++; return; } // still not found: her cells stay exactly as she typed them
      const status = lookedUp.get(`${itemKey(slug(line.description))}|${sup.id}`);
      const word = status === "not_found" ? "not found" : status === "blocked" || status === "login_required" ? "site blocked" : undefined;
      if (!word) { stats.notChecked++; return; } // never searched, or searched without a usable answer: left empty
      if (/^[a-z]?$/i.test(typed.name)) nameCell.value = sup.name;
      ownStyle(codeCell, priceCell);
      codeCell.value = word; priceCell.value = word; codeCell.fill = priceCell.fill = RED;
      stats.notFound++;
    });
    const priceRefs = form.groups.map((g) => `${letter(g.priceCol)}${fr.row}`).join(",");
    const low = prices.length ? prices.reduce((a, b) => (b.pounds < a.pounds ? b : a)) : undefined;
    const lower = ordered ? onOrder?.pounds : low?.pounds;
    if (form.lowerCol && ordered) {
      // follow the order: the price she will pay, in its traffic-light colour; red and empty when the row is not on the order
      const c = row.getCell(form.lowerCol);
      ownStyle(c);
      c.value = onOrder ? { formula: onOrder.ref, result: onOrder.pounds } : null; c.numFmt = GBP;
      c.fill = onOrder ? (onOrder.check ? AMBER : GREEN) : RED;
    } else if (form.lowerCol) {
      const c = row.getCell(form.lowerCol);
      ownStyle(c);
      c.value = { formula: `IF(COUNT(${priceRefs})=0,"",MIN(${priceRefs}))`, result: lower ?? "" }; c.numFmt = GBP;
      // the lowest price comes from a cell that needs checking: carry the warning along
      if (low && prices.some((x) => x.pounds === low.pounds && x.check) && !prices.some((x) => x.pounds === low.pounds && !x.check)) c.fill = AMBER;
    }
    if (form.lowerCol && form.finalCol && form.qtyCol) {
      const m = `${letter(form.lowerCol)}${fr.row}`, n = `${letter(form.qtyCol)}${fr.row}`, q = Number(fr.qty);
      const c = row.getCell(form.finalCol);
      ownStyle(c);
      // a blank Quantity counts as one, as on the order, so her Total cost agrees with the order's goods total
      const count = fr.qty && Number.isFinite(q) ? q : 1;
      c.value = { formula: `IF(${m}="","",${m}*IF(${n}="",1,${n}))`, result: lower !== undefined ? Math.round(lower * count * 100) / 100 : "" }; c.numFmt = GBP;
    }
  });
  if (form.finalCol && form.totalCol && form.rows.length) {
    const first = form.rows[0]!.row, last = form.rows[form.rows.length - 1]!.row, f = letter(form.finalCol);
    const c = ws.getRow(first).getCell(form.totalCol);
    let sum = 0;
    for (const fr of form.rows) { const v = ws.getRow(fr.row).getCell(form.finalCol).value as { result?: unknown } | null; if (v && typeof v.result === "number") sum += v.result; }
    ownStyle(c);
    c.value = { formula: `SUM(${f}${first}:${f}${last})`, result: Math.round(sum * 100) / 100 }; c.numFmt = GBP;
  }
  wb.calcProperties.fullCalcOnLoad = true;
  res.data = await roomyNotes(Buffer.from(await wb.xlsx.writeBuffer()));
  return res;
}

/** Latest lookup status per `${canonical item key}|${supplierId}`: which supplier sites were actually searched for an item. */
export function lookupStatuses(db: DB): Map<string, string> {
  const out = new Map<string, { status: string; at: string }>();
  for (const r of db.prepare("SELECT item_key, supplier_id, status, checked_at FROM lookups").all() as { item_key: string; supplier_id: string; status: string; checked_at: string }[]) {
    const k = `${itemKey(r.item_key)}|${r.supplier_id}`, prev = out.get(k);
    if (!prev || prev.at < r.checked_at) out.set(k, { status: r.status, at: r.checked_at });
  }
  return new Map([...out].map(([k, v]) => [k, v.status]));
}
