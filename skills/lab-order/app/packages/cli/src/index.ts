import { Command, CommanderError } from "commander";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { basename, dirname, extname, join, resolve } from "node:path";
import {
  loadConfig, openDb, syncSuppliers, addProductsCsv, importFile, saveList, planOrder, recordExport, buildOrderSheet,
  orderSheetXlsx, orderSheetCsv, optionsXlsx, needsYouRows, listNames, getList, addressIsPlaceholder, parseUkDate, todayIso, formatGBP, ConfigError, NotFoundError, readPriceListFile, importPriceList,
  planLookups, browsableSuppliers, loadPromptTemplate, checkSupplier,
  searchAddress, searchQuery, recordReply, orderSummary, decide, undoDecision, formatQuantity, DecisionError, newSupplier, type DecisionKind,
  readForm, formSuppliers, seedFormPrices, fillForm, choiceRows, foundRows, lookupStatuses, itemKey, slug,
  type AppConfig,
} from "@lab/core";
export const CLI_VERSION = "0.1.0";

export interface Io { out: (s: string) => void; err: (s: string) => void }
const defaultIo: Io = { out: (s) => process.stdout.write(s + "\n"), err: (s) => process.stderr.write(s + "\n") };


const REVIEW_TEXT: Record<string, string> = {
  schema: "the answer was not in the expected form, so it was ignored",
  price: "the price looked wrong, so it was ignored",
  code_pattern: "the product code wasn't a product code at all, so it was ignored",
  off_domain: "the page was on another website, so it was ignored",
  pack: "the pack size could not be understood, so it was ignored",
  page_not_visited: "the product page was not actually opened, so it was ignored",
  agent_error: "the browser could not finish this lookup",
};
const REVIEW_ADVICE = "Check it on the supplier's website, or run lab lookups --refresh.";

function reviewRows(db: ReturnType<typeof openDb>, listName?: string) {
  return db.prepare(`SELECT r.id, r.supplier_id AS supplierId, r.item_key AS itemKey, r.reason, r.detail, r.line_no AS line, ll.description
    FROM review_queue r LEFT JOIN lists l ON l.id = r.list_id LEFT JOIN list_lines ll ON ll.list_id = r.list_id AND ll.line_no = r.line_no
    WHERE r.resolved = 0 ${listName ? "AND l.name = ?" : ""} ORDER BY r.id`).all(...(listName ? [listName] : [])) as
    { id: number; supplierId: string; itemKey: string; reason: string; detail: string; line: number | null; description: string | null }[];
}

class UserError extends Error {}

/** Walk up from `start` to the folder holding config/rules.yaml. */
export function findRoot(start = process.cwd()): string {
  if (process.env.LAB_ROOT) return resolve(process.env.LAB_ROOT);
  let d = resolve(start);
  for (;;) {
    if (existsSync(join(d, "config", "rules.yaml"))) return d;
    const up = dirname(d);
    if (up === d) throw new UserError("Can't find config/rules.yaml. Run from your lab-orders folder or set LAB_ROOT.");
    d = up;
  }
}

interface Globals { db?: string; root?: string; date?: string }

function context(g: Globals) {
  const root = g.root ? resolve(g.root) : findRoot();
  const cfg: AppConfig = loadConfig(root);
  const db = openDb(g.db ? resolve(g.db) : join(root, "data", "lab.sqlite"));
  syncSuppliers(db, cfg.suppliers);
  let today = todayIso();
  if (g.date) { try { today = parseUkDate(g.date); } catch { throw new UserError(`--date "${g.date}" is not a date`); } }
  return { root, cfg, db, today };
}

export function listNameFromPath(p: string): string {
  return basename(p, extname(p)).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export async function run(argv: string[], io: Io = defaultIo): Promise<number> {
  const program = new Command();
  program.name("lab").description("Lab supplier pricing and order sheets").version(CLI_VERSION)
    .option("--db <path>", "database file (default data/lab.sqlite)")
    .option("--root <dir>", "folder holding config/ and suppliers/")
    .option("--date <date>", "treat this as today (for testing)")
    .exitOverride()
    .configureOutput({ writeOut: (s) => io.out(s.trimEnd()), writeErr: (s) => io.err(s.trimEnd()) });

  const g = () => program.opts<Globals>();

  const catalogue = program.command("catalogue").description("manage the local product catalogue");
  catalogue.command("add-csv <file>").description("add or update hand-entered products from a CSV").action((file: string) => {
    const { db, cfg } = context(g());
    if (!existsSync(file)) throw new UserError(`File not found: ${file}`);
    const r = addProductsCsv(db, readFileSync(file, "utf8"), cfg.suppliers);
    for (const e of r.errors) io.err(`Row ${e.row}: ${e.message}`);
    io.out(`Added ${r.added} product${r.added === 1 ? "" : "s"}${r.errors.length ? `, ${r.errors.length} rows skipped` : ""}`);
    if (r.added === 0 && r.errors.length) throw new UserError("No products added");
  });

  catalogue.command("import-pricelist <supplier> <file>").description("load a supplier's own price list (CSV or Excel)")
    .option("--valid-on <date>", "date on the price list (default today)")
    .action(async (supplierId: string, file: string, o: { validOn?: string }) => {
      const { db, cfg, today } = context(g());
      const sup = cfg.suppliers.find((s) => s.id === supplierId);
      if (!sup) throw new UserError(`No supplier "${supplierId}". Suppliers: ${cfg.suppliers.map((s) => s.id).join(", ")}`);
      if (!existsSync(file)) throw new UserError(`File not found: ${file}`);
      let validOn = today;
      if (o.validOn) { try { validOn = parseUkDate(o.validOn); } catch { throw new UserError(`--valid-on "${o.validOn}" is not a date`); } }
      const { rows, headerRow } = await readPriceListFile(readFileSync(file), file, sup.priceList?.sheet);
      const r = importPriceList(db, sup, rows, { validOn, headerRow, sanity: cfg.rules.priceSanity });
      for (const x of r.skipped) io.err(`Row ${x.row}: ${x.message}`);
      io.out(`Loaded ${r.added} prices from ${sup.name}'s price list (dated ${validOn})${r.skipped.length ? `, ${r.skipped.length} rows skipped` : ""}`);
      if (r.added === 0) throw new UserError("Nothing loaded. Check the column names in the supplier's priceList settings.");
    });

  program.command("import <file>").description("import a shopping list (CSV, XLSX or a text file of lines)")
    .option("--name <name>", "list name (default: file name)")
    .option("--replace", "replace an existing list with the same name")
    .option("--form <file>", "the comparison form (xlsx) this list was read from: prices already typed on it are kept (implied when <file> is the form)")
    .option("--suppliers <ids>", "which supplier each 'supplier N' column group on the form is, in order, comma-separated")
    .action(async (file: string, o: { name?: string; replace?: boolean; form?: string; suppliers?: string }) => {
      if (!existsSync(file)) throw new UserError(`File not found: ${file}`);
      const { db, cfg, today } = context(g());
      const name = o.name ?? listNameFromPath(file);
      const existing = getList(db, name);
      if (existing && !o.replace) {
        throw new UserError(`A list called ${name} already exists (${existing.lines.length} lines). Add --replace to overwrite it, or --name <new-name> to keep both.`);
      }
      const r = await importFile(file);
      for (const e of r.errors) io.err(`Row ${e.row}: ${e.message}`);
      if (r.lines.length === 0) throw new UserError("No lines imported. Fix the rows above and import again.");
      saveList(db, name, r.lines, resolve(file));
      io.out(`Imported ${r.lines.length} lines into ${name}${existing ? ` (replaced ${existing.lines.length} lines)` : ""}`);
      if (r.errors.length) io.out(`${r.errors.length} row${r.errors.length === 1 ? " was" : "s were"} skipped. Fix ${r.errors.length === 1 ? "it" : "them"} in the file and run the import again with --replace.`);
      const formFile = o.form ?? (extname(file).toLowerCase() === ".xlsx" ? file : undefined);
      if (o.form && !existsSync(o.form)) throw new UserError(`File not found: ${o.form}`);
      const form = formFile ? await readForm(readFileSync(formFile)) : undefined;
      if (o.form && !form) throw new UserError(`${o.form} is not a comparison form (no "supplier 1 / supplier 1 code / supplier 1 price" headings).`);
      if (form) {
        try {
          const sups = formSuppliers(form, cfg, o.suppliers?.split(","));
          const seed = seedFormPrices(db, form, r.lines, sups, today);
          io.out(`Comparison form: ${form.groups.map((x, i) => `supplier ${x.n} = ${sups[i]?.name ?? "not known yet"}`).join(", ")}`);
          for (const [name, n] of seed.bySupplier) io.out(`Kept ${n} price${n === 1 ? "" : "s"} already on the form for ${name}`);
          for (const x of seed.skipped) io.err(`Row ${x.row}: ${x.message} (not kept)`);
          // a row with no Quantity counts as one, so the order sheet lists every row; she changes the numbers she wants
          const noQty = form.rows.filter((fr) => !fr.qty).length;
          if (noQty) io.out(`${noQty} row${noQty === 1 ? " has" : "s have"} no Quantity: counted as 1 each on the form and the order sheet`);
        } catch (e) { throw new UserError((e as Error).message); }
      }
    });

  program.command("lists").description("show shopping lists").action(() => {
    const { db } = context(g());
    const ls = listNames(db);
    if (!ls.length) io.out("No lists yet. Try: lab import lists/spring-chem.csv");
    for (const l of ls) io.out(`${l.name}\t${l.lineCount} lines\t${l.updatedAt.slice(0, 10)}`);
  });

  program.command("export").description("write the final order sheet and options sheet")
    .option("--list <name>", "list to export (can be left out when there is only one)")
    .option("--out <dir>", "folder to write to (default exports/)")
    .option("--form <file>", "also fill in a copy of the comparison form (xlsx); the original is not changed")
    .option("--suppliers <ids>", "which supplier each 'supplier N' column group on the form is, in order, comma-separated")
    .action(async (o: { list?: string; out?: string; form?: string; suppliers?: string }) => {
      const { db, cfg, root, today } = context(g());
      const names = listNames(db).map((l) => l.name);
      if (!o.list) {
        if (names.length === 1) o.list = names[0]!;
        else throw new UserError(names.length ? `Which list? Add --list with one of: ${names.join(", ")}` : "No lists yet. Import one first: lab import <file>");
      }
      if (!names.includes(o.list)) throw new UserError(`No list called "${o.list}".${names.length ? ` Lists: ${names.join(", ")}` : ""}`);
      const list = o.list;
      const plan = planOrder(db, cfg, list, today);
      const sheet = buildOrderSheet(plan.result, cfg, { listName: list, requisitionDate: today });
      const outDir = resolve(o.out ?? join(root, "exports"));
      mkdirSync(outDir, { recursive: true });
      const files = {
        xlsx: join(outDir, `${list}-order.xlsx`),
        csv: join(outDir, `${list}-order.csv`),
        options: join(outDir, `${list}-options.xlsx`),
      };
      // products she (or the agent, judging for her) said are not this item are not shown as options anywhere
      const offered = new Map([...plan.input.candidatesByLine].map(([id, cs]) => [id, cs.filter((c) => !(plan.input.decisions?.get(id)?.notThis ?? []).includes(c.productId))]));
      // what was written down when each supplier page was read (data/replies/<list>_<line>_<supplier>.json), for the notes and the "How we chose" tab
      const remarks = new Map<string, string>();
      for (const l of plan.list.lines) for (const sup of cfg.suppliers) {
        const f = join(root, "data", "replies", `${list}_${l.id}_${sup.id}.json`);
        if (!existsSync(f)) continue;
        try { const note = (JSON.parse(readFileSync(f, "utf8")) as { note?: unknown }).note; if (typeof note === "string" && note.trim()) remarks.set(`${l.id}|${sup.id}`, note.trim()); } catch { /* an unreadable reply file just means no remark */ }
      }
      const formRows = o.form && existsSync(o.form) ? (await readForm(readFileSync(o.form)))?.rows : undefined;
      const labels = formRows?.length === plan.list.lines.length ? new Map(plan.list.lines.map((l, i) => [l.id, formRows[i]!.row])) : undefined;
      const notThis = new Map([...(plan.input.decisions ?? [])].map(([id, d]) => [id, d.notThis ?? []]));
      const choices = choiceRows(plan.result, cfg, offered, remarks, labels, o.suppliers?.split(","));
      // the order workbook is the whole record: how each line was chosen, then every product found (the options file's content)
      // lines written for her about this list (alternatives, things to confirm): one per line in lists/<name>-notes.txt
      const notesFile = join(root, "lists", `${list}-notes.txt`);
      if (existsSync(notesFile)) choices.extra = readFileSync(notesFile, "utf8").split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
      choices.found = foundRows(plan.result, cfg, plan.input.candidatesByLine, notThis, remarks, labels);
      writeFileSync(files.xlsx, await orderSheetXlsx(sheet, cfg.layout, choices));
      writeFileSync(files.csv, orderSheetCsv(sheet, cfg.layout));
      writeFileSync(files.options, await optionsXlsx(plan.result, cfg, plan.input.candidatesByLine));
      if (o.form) {
        if (!existsSync(o.form)) throw new UserError(`File not found: ${o.form}`);
        const original = readFileSync(o.form);
        const formFile = join(outDir, `${list}-form.xlsx`);
        if (resolve(formFile) === resolve(o.form)) throw new UserError("The filled form would overwrite the original. Choose another --out folder.");
        try {
          const form = await readForm(original);
          if (!form) throw new Error(`${o.form} is not a comparison form (no "supplier 1 / supplier 1 code / supplier 1 price" headings).`);
          // a supplier whose every find for a line was ruled out has, in effect, nothing for it: say "not found", don't leave it looking unsearched
          const statuses = lookupStatuses(db);
          for (const l of plan.list.lines) for (const sup of cfg.suppliers) {
            const had = (plan.input.candidatesByLine.get(l.id) ?? []).some((c) => c.supplierId === sup.id);
            if (had && !(offered.get(l.id) ?? []).some((c) => c.supplierId === sup.id)) statuses.set(`${itemKey(slug(l.description))}|${sup.id}`, "not_found");
          }
          const filled = await fillForm(original, plan.list.lines, offered, formSuppliers(form, cfg, o.suppliers?.split(",")), statuses, remarks,
            new Map(plan.result.picks.map((p) => [p.lineId, p.status === "ready" ? p.chosen?.productId : undefined])));
          writeFileSync(formFile, filled.data);
          io.out(`Wrote ${formFile}`);
          for (const x of filled.groups) io.out(`  Form, ${x.supplier}: ${x.filled} filled (${x.check} to check), ${x.kept} left as typed, ${x.notFound} not found, ${x.notChecked} not looked up yet`);
          for (const x of filled.leftAsTyped) io.out(`  Form row ${x.row}: kept what was typed for ${x.supplier}; the site search found ${x.found}`);
          for (const x of filled.differs) io.err(`Warning: form row ${x.row} reads "${x.form}" but the list line in that position is "${x.list}". Check the list and the form are still in step.`);
        } catch (e) { throw new UserError((e as Error).message); }
      }
      recordExport(db, plan);
      io.out(`${sheet.readyCount} lines ready, ${sheet.needsYouCount} need you`);
      for (const r of sheet.requisitions) io.out(`  ${r.supplier.name}: ${r.lines.length} lines, ${formatGBP(r.footer.goodsPence)} ex VAT, delivery ${formatGBP(r.footer.deliveryPence)}`);
      for (const n of needsYouRows(plan.result)) io.out(`  Needs you, line ${n.line} ${n.item}: ${n.detail}`);
      for (const f of plan.result.flags) io.out(`  Tip: ${f.text}`);
      for (const r of sheet.requisitions) if (r.deliveryUnknown) io.err(`Warning: ${r.supplier.name}'s delivery charge is not known. Check before submitting.`);
      for (const r of sheet.requisitions) if (r.surchargeUnknown) io.err(`Warning: ${r.supplier.name}'s hazardous goods carriage charge is not known. Ask them before submitting.`);
      if (sheet.needsYouCount) io.out("Lines that need you stay off the order sheet. To settle them now, fix the list (or products) and run lab import --replace, then export again.");
      if (sheet.readyCount === 0) io.err("Warning: no lines are ready, so the order sheet is empty.");
      if (addressIsPlaceholder(cfg.layout.defaults.deliveryAddress)) io.err("Warning: delivery address not set. Edit deliveryAddress in config/finance-layout.yaml.");
      io.out(`Wrote ${files.xlsx}`);
      io.out(`Wrote ${files.csv}`);
      io.out(`Wrote ${files.options}`);
    });


  // ---- Commands for a chat assistant (see SKILL.md): it browses in Chrome, code does the rest ----
  const pickList = (db: ReturnType<typeof openDb>, name?: string) => {
    const names = listNames(db).map((l) => l.name);
    const n = name ?? (names.length === 1 ? names[0] : undefined);
    if (!n) throw new UserError(names.length ? `Which list? Add --list with one of: ${names.join(", ")}` : "No lists yet.");
    const l = getList(db, n);
    if (!l) throw new UserError(`No list called "${n}".`);
    return l;
  };

  program.command("lookups").description("list the website lookups still needed for a list, as JSON (prices from the last 14 days are reused)")
    .option("--list <name>", "list")
    .option("--supplier <id...>", "only these suppliers")
    .option("--refresh", "include lookups done recently")
    .action((o: { list?: string; supplier?: string[]; refresh?: boolean }) => {
      const { db, cfg, today } = context(g());
      const list = pickList(db, o.list);
      let suppliers;
      try { suppliers = browsableSuppliers(cfg, o.supplier); } catch (e) { throw new UserError((e as Error).message); }
      const lp = planLookups(db, cfg, list, today, suppliers, { refresh: !!o.refresh, skipGaveUpToday: true });
      const byId = new Map(cfg.suppliers.map((s) => [s.id, s]));
      io.out(JSON.stringify({
        list: list.name, reused: lp.skippedFresh, leftForLater: lp.capped, triedToday: lp.triedToday,
        blockedSites: lp.blockedSites.map((b) => ({ supplier: byId.get(b.supplierId)?.name ?? b.supplierId, status: b.status })),
        reusedItems: list.lines.length - new Set(lp.jobs.map((j) => j.lineId)).size,
        lookups: lp.jobs.map((j) => {
          const s = byId.get(j.supplierId)!;
          return { job: j.jobId, supplier: s.name, website: `https://${s.domain}/`, searchUrl: searchAddress(j, s) ?? null, searchWords: searchQuery(j.description), item: j.description, quantity: formatQuantity(j.qty), codeHint: s.productCodePattern, siteTips: s.siteTips };
        }),
      }, null, 2));
    });

  program.command("record").description("save what was read on a supplier's website for one lookup (same checks as the automatic browser)")
    .requiredOption("--job <id>", "lookup id from lab lookups")
    .requiredOption("--file <reply.json>", "the reply in the prompts/discover.md shape")
    .action((o: { job: string; file: string }) => {
      const { db, cfg, today } = context(g());
      const listName = o.job.split(":").slice(0, -2).join(":");
      const list = pickList(db, listName);
      if (!existsSync(o.file)) throw new UserError(`File not found: ${o.file}`);
      let raw: unknown;
      try { raw = JSON.parse(readFileSync(o.file, "utf8")); } catch (e) { throw new UserError(`${o.file} is not valid JSON: ${(e as Error).message}`); }
      try {
        const { result, text } = recordReply(db, cfg, list, o.job, raw, `${today}${new Date().toISOString().slice(10)}`);
        io.out(text);
        if (result.status === "failed") failedExit = true;
      } catch (e) { throw new UserError((e as Error).message); }
    });

  program.command("summary").description("what auto-select picked, what needs you, what wasn't found")
    .option("--list <name>", "list")
    .option("--json", "as JSON")
    .action((o: { list?: string; json?: boolean }) => {
      const { db, cfg, today } = context(g());
      const list = pickList(db, o.list);
      const s = orderSummary(planOrder(db, cfg, list.name, today), cfg);
      if (o.json) { io.out(JSON.stringify(s, null, 2)); return; }
      io.out(`${s.list}: ${s.picked.length} picked, ${s.questions.length} need you, ${s.notFound.length} not found. ${formatGBP(s.totals.exVatPence)} ex VAT (${formatGBP(s.totals.incVatPence)} inc VAT).`);
      for (const x of s.suppliers) io.out(`  ${x.name}: ${x.lines} lines, ${formatGBP(x.goodsPence)} + delivery ${x.deliveryUnknown ? "not known" : formatGBP(x.deliveryPence)}${x.surchargePence ? ` + hazardous ${formatGBP(x.surchargePence)}` : ""}`);
      for (const q of s.questions) io.out(`  ? line ${q.line} ${q.item}: ${q.ask.join("; ")}${q.suggested ? ` [suggested #${q.suggested.productId} ${q.suggested.supplier} ${q.suggested.name} ${formatGBP(q.suggested.goodsPence)}]` : ""}${q.others.map((c) => ` [#${c.productId} ${c.supplier} ${c.name} ${formatGBP(c.goodsPence)}]`).join("")}`);
      for (const n of s.notFound) io.out(`  - line ${n.line} ${n.item}: ${n.why}`);
    });

  program.command("decide").description("settle a line: choose <productId>, pick <productId>, not-this <productId>, keep, skip, later, accept-price, restricted-ok, undo")
    .option("--list <name>", "list")
    .requiredOption("--line <n>", "line number")
    .argument("<action>", "choose | pick | not-this | keep | skip | later | accept-price | restricted-ok | undo")
    .argument("[productId]", "for choose, pick and not-this")
    .action((action: string, productId: string | undefined, o: { list?: string; line: string }) => {
      const { db, cfg, today } = context(g());
      const list = pickList(db, o.list);
      const lineNo = Number(o.line);
      const pick = planOrder(db, cfg, list.name, today).result.picks.find((p) => Number(p.lineId) === lineNo);
      if (!pick) throw new UserError(`List ${list.name} has no line ${lineNo}`);
      const now = new Date().toISOString();
      const kinds: Record<string, [DecisionKind, Record<string, unknown>] | undefined> = {
        // keep / choose also confirm the match, so the same product is a sure match on every future list (never re-asked)
        choose: productId ? ["confirm_match", { productId: Number(productId) }] : undefined,
        // pick a product for this list only, without calling it the same item: it stays a "close match" (amber) for her to check
        pick: productId ? ["choose", { productId: Number(productId) }] : undefined,
        // a product that is not what this line asks for (wrong spec, wrong kind): never offered or shown for this line again
        "not-this": productId ? ["not_this", { productIds: [Number(productId)] }] : undefined,
        keep: pick.chosen ? ["confirm_match", { productId: pick.chosen.productId }] : undefined,
        skip: ["set_aside", { how: "skip" }],
        later: ["set_aside", { how: "later" }],
        "accept-price": pick.chosen ? ["accept_price", { productId: pick.chosen.productId, pricePence: pick.chosen.pricePence }] : undefined,
        "restricted-ok": ["restricted_ok", {}],
      };
      try {
        if (action === "undo") { for (const k of ["confirm_match", "choose", "set_aside", "accept_price", "restricted_ok"] as DecisionKind[]) undoDecision(db, list, lineNo, k, now); }
        else {
          const k = kinds[action];
          if (!k) throw new UserError(action in kinds ? `Nothing to ${action} on line ${lineNo}` : `Unknown action "${action}"`);
          if ((action === "choose" || action === "pick") && !pick.ranked.some((c) => c.productId === Number(productId))) {
            // a product the rules ruled out (out of stock, wrong unit, restricted...) would be silently ignored: refuse instead
            const out = pick.rejected.find((r) => r.candidate.productId === Number(productId));
            throw new UserError(`Line ${lineNo}: can't choose product ${productId}: ${out ? out.text : "it isn't an option for this line"}. Nothing changed.`);
          }
          decide(db, list, lineNo, k[0], k[1], now);
        }
      } catch (e) { if (e instanceof DecisionError) throw new UserError(e.message); throw e; }
      const after = orderSummary(planOrder(db, cfg, list.name, today), cfg);
      const st = after.picked.find((x) => x.line === lineNo) ? "picked" : after.questions.find((x) => x.line === lineNo) ? "still needs you" : after.setAside.find((x) => x.line === lineNo) ? "left off" : "not found";
      io.out(`Line ${lineNo}: ${st}. ${after.picked.length} picked, ${after.questions.length} need you.`);
    });

  program.command("review").description("show supplier results that failed the checks")
    .option("--list <name>", "only this list")
    .action((o: { list?: string }) => {
      const { db, cfg } = context(g());
      const rows = reviewRows(db, o.list);
      if (!rows.length) { io.out("Nothing to review."); return; }
      const nm = (id: string) => cfg.suppliers.find((s) => s.id === id)?.name ?? id;
      for (const r of rows) {
        io.out(`${r.line ? `Line ${r.line}, ` : ""}${r.description ?? r.itemKey} at ${nm(r.supplierId)}: ${REVIEW_TEXT[r.reason] ?? r.reason}`);
        io.out(`  ${r.detail}. ${REVIEW_ADVICE}`);
      }
    });

  const supplierCmd = program.command("supplier").description("supplier set-up");
  supplierCmd.command("add <name> <website>").description("add a supplier from its name and website (search box and delivery terms found later)")
    .action((name: string, website: string) => {
      const { cfg, root } = context(g());
      let r;
      try { r = newSupplier(name, website, cfg.suppliers.map((s) => s.id)); } catch (e) { throw new UserError((e as Error).message); }
      const bare = (d: string) => d.replace(/^www\./, "");
      const dup = cfg.suppliers.find((s) => bare(s.domain) === bare(r.supplier.domain));
      if (dup) throw new UserError(`${r.supplier.domain} is already set up as ${dup.name}`);
      const file = join(root, "suppliers", `${r.supplier.id}.yaml`);
      writeFileSync(file, r.yaml, { flag: "wx" });
      io.out(`Added ${r.supplier.name} (${r.supplier.domain}) as ${r.supplier.id}. Delivery charges not known yet: edit ${file} when you know them.`);
    });

  supplierCmd.command("check <id>").description("check a supplier's settings (nothing is saved)")
    .option("--item <text>", "item to test with", "copper sulphate 500 g")
    .action(async (id: string, o: { item: string }) => {
      const { cfg, root } = context(g());
      const sup = cfg.suppliers.find((s) => s.id === id);
      if (!sup) throw new UserError(`No supplier "${id}". Suppliers: ${cfg.suppliers.map((s) => s.id).join(", ")}`);
      const lines = await checkSupplier(cfg, sup, { item: o.item, template: loadPromptTemplate(root) });
      for (const l of lines) io.out(`${l.ok === true ? "PASS" : l.ok === "warn" ? "WARN" : "FAIL"}  ${l.text}`);
      if (lines.some((l) => l.ok === false)) failedExit = true;
    });

  program.command("setup").description("check suppliers, budget codes, rules and address").action(() => {
    const { cfg, root } = context(g());
    io.out(`Config folder: ${root}`);
    io.out(`Suppliers: ${cfg.suppliers.map((s) => `${s.name}${s.contracted ? " (contracted)" : ""}`).join(", ") || "none"}`);
    io.out(`Budget codes: ${cfg.budgetCodes.map((b) => b.code).join(", ")}`);
    io.out(`Delivery address: ${cfg.layout.defaults.deliveryAddress}`);
    io.out("Edit config/*.yaml and suppliers/*.yaml to change these.");
  });

  let stoppedExit = false, failedExit = false;
  try {
    await program.parseAsync(argv, { from: "user" });
    if (stoppedExit) return 130;
    if (failedExit) return 1;
    return 0;
  } catch (e) {
    if (e instanceof CommanderError) return e.exitCode === 0 ? 0 : 1;
    if (e instanceof UserError || e instanceof ConfigError || e instanceof NotFoundError) {
      io.err(e.message);
      return 1;
    }
    io.err(`Something went wrong: ${(e as Error).message}`);
    return 1;
  }
}
