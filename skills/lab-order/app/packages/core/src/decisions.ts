import type { DB } from "./catalogue/db.js";
import { logRun } from "./catalogue/products.js";
import type { StoredList } from "./catalogue/lists.js";
import { slug } from "./match.js";
import type { LineDecisions } from "./rules/types.js";

export type DecisionKind = "choose" | "not_this" | "confirm_match" | "accept_price" | "set_aside" | "restricted_ok" | "ignore_free_delivery";

export interface DecisionRow { lineNo: number; kind: DecisionKind; value: Record<string, unknown>; decidedAt: string }

export function listDecisions(db: DB, listId: number): DecisionRow[] {
  return (db.prepare("SELECT line_no, kind, value_json, decided_at FROM line_decisions WHERE list_id = ? ORDER BY line_no, kind").all(listId) as
    { line_no: number; kind: DecisionKind; value_json: string; decided_at: string }[])
    .map((r) => ({ lineNo: r.line_no, kind: r.kind, value: JSON.parse(r.value_json) as Record<string, unknown>, decidedAt: r.decided_at }));
}

/** Decisions shaped for the rules: per line id, plus list-level free-delivery dismissals. */
export function decisionsForRules(db: DB, listId: number): { perLine: Map<string, LineDecisions>; ignoreFreeDelivery: string[] } {
  const perLine = new Map<string, LineDecisions>();
  const ignore: string[] = [];
  for (const d of listDecisions(db, listId)) {
    if (d.kind === "ignore_free_delivery") { ignore.push(...((d.value.supplierIds as string[] | undefined) ?? [])); continue; }
    const id = String(d.lineNo);
    const cur = perLine.get(id) ?? {};
    switch (d.kind) {
      case "choose": cur.choose = Number(d.value.productId); break;
      case "not_this": cur.notThis = (d.value.productIds as number[]) ?? []; break;
      case "accept_price": cur.acceptPrice = { productId: Number(d.value.productId), pricePence: Number(d.value.pricePence) }; break;
      case "set_aside": cur.setAside = d.value.how === "later" ? "later" : "skip"; break;
      case "restricted_ok": cur.restrictedOk = true; break;
      case "confirm_match": break; // applied through match_groups
    }
    perLine.set(id, cur);
  }
  return { perLine, ignoreFreeDelivery: ignore };
}

export class DecisionError extends Error {}

/** Record one of the technician's decisions. Logged to run_log for audit. */
export function decide(db: DB, list: StoredList, lineNo: number, kind: DecisionKind, value: Record<string, unknown>, now = new Date().toISOString()): void {
  const line = list.lines.find((l) => Number(l.id) === lineNo);
  if (!line && kind !== "ignore_free_delivery") throw new DecisionError(`List ${list.name} has no line ${lineNo}`);
  db.transaction(() => {
    if (kind === "not_this") {
      const prev = db.prepare("SELECT value_json FROM line_decisions WHERE list_id = ? AND line_no = ? AND kind = 'not_this'").get(list.id, lineNo) as { value_json: string } | undefined;
      const ids = new Set<number>([...(prev ? (JSON.parse(prev.value_json).productIds as number[]) : []), ...((value.productIds as number[]) ?? [])]);
      value = { productIds: [...ids] };
      db.prepare("DELETE FROM line_decisions WHERE list_id = ? AND line_no = ? AND kind IN ('choose','confirm_match')").run(list.id, lineNo);
    }
    if (kind === "ignore_free_delivery") {
      const prev = db.prepare("SELECT value_json FROM line_decisions WHERE list_id = ? AND line_no = 0 AND kind = 'ignore_free_delivery'").get(list.id) as { value_json: string } | undefined;
      const ids = new Set<string>([...(prev ? (JSON.parse(prev.value_json).supplierIds as string[]) : []), ...((value.supplierIds as string[]) ?? [])]);
      value = { supplierIds: [...ids] };
      lineNo = 0;
    }
    if (kind === "confirm_match" && line) {
      const productId = Number(value.productId);
      db.prepare(`INSERT INTO match_groups (group_key, product_id, confidence, confirmed) VALUES (?, ?, 'same', 1)
        ON CONFLICT(group_key, product_id) DO UPDATE SET confidence = 'same', confirmed = 1`).run(slug(line.description), productId);
      // confirming a match also picks it for this line
      db.prepare(`INSERT INTO line_decisions (list_id, line_no, kind, value_json, decided_at) VALUES (?, ?, 'choose', ?, ?)
        ON CONFLICT(list_id, line_no, kind) DO UPDATE SET value_json = excluded.value_json, decided_at = excluded.decided_at`).run(list.id, lineNo, JSON.stringify({ productId }), now);
    }
    db.prepare(`INSERT INTO line_decisions (list_id, line_no, kind, value_json, decided_at) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(list_id, line_no, kind) DO UPDATE SET value_json = excluded.value_json, decided_at = excluded.decided_at`).run(list.id, lineNo, kind, JSON.stringify(value), now);
    logRun(db, { ts: now, job: `${list.name}:${lineNo}`, action: "override", result: `${kind} ${JSON.stringify(value)}` });
  })();
}

export function undoDecision(db: DB, list: StoredList, lineNo: number, kind: DecisionKind, now = new Date().toISOString()): void {
  db.transaction(() => {
    db.prepare("DELETE FROM line_decisions WHERE list_id = ? AND line_no = ? AND kind = ?").run(list.id, lineNo, kind);
    if (kind === "confirm_match") db.prepare("DELETE FROM line_decisions WHERE list_id = ? AND line_no = ? AND kind = 'choose'").run(list.id, lineNo);
    logRun(db, { ts: now, job: `${list.name}:${lineNo}`, action: "override", result: `undo ${kind}` });
  })();
}

/** Set budget codes on lines (validated by the caller against config). */
export function setBudgetCode(db: DB, list: StoredList, lineNos: number[], code: string, now = new Date().toISOString()): void {
  db.transaction(() => {
    const upd = db.prepare("UPDATE list_lines SET budget_code = ? WHERE list_id = ? AND line_no = ?");
    for (const n of lineNos) upd.run(code, list.id, n);
    logRun(db, { ts: now, job: list.name, action: "override", result: `budget_code ${code} lines ${lineNos.join(",")}` });
  })();
}
