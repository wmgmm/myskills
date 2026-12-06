import type { DB } from "./db.js";
import type { LineItem } from "../types.js";
import type { Dim } from "../units.js";
import { normaliseText } from "../units.js";

export interface StoredList {
  id: number;
  name: string;
  sourcePath?: string | undefined;
  createdAt: string;
  updatedAt: string;
  lines: LineItem[];
}

/** Save a list by name. Re-importing the same name replaces its lines. */
export function saveList(db: DB, name: string, lines: LineItem[], sourcePath?: string, now = new Date().toISOString()): number {
  return db.transaction(() => {
    const existing = db.prepare("SELECT id FROM lists WHERE name = ?").get(name) as { id: number } | undefined;
    let id: number;
    if (existing) {
      id = existing.id;
      db.prepare("UPDATE list_lines SET order_id = NULL WHERE list_id = ?").run(id);
      db.prepare("DELETE FROM orders WHERE list_id = ? AND status = 'planned'").run(id);
      db.prepare("DELETE FROM list_lines WHERE list_id = ?").run(id);
      db.prepare("DELETE FROM line_decisions WHERE list_id = ?").run(id);
      db.prepare("UPDATE lists SET source_path = ?, updated_at = ? WHERE id = ?").run(sourcePath ?? null, now, id);
    } else {
      id = Number(db.prepare("INSERT INTO lists (name, source_path, created_at, updated_at) VALUES (?, ?, ?, ?)").run(name, sourcePath ?? null, now, now).lastInsertRowid);
    }
    const ins = db.prepare(`INSERT INTO list_lines (list_id, line_no, description, qty_milli, qty_dim, needed_by, budget_code, department, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    lines.forEach((l, i) => ins.run(id, i + 1, l.description, l.qty.milli, l.qty.dim, l.neededBy ?? null, l.budgetCode ?? null, l.department ?? null, l.notes ?? null));
    return id;
  })();
}

interface LineRow { line_no: number; description: string; qty_milli: number; qty_dim: Dim; needed_by: string | null; budget_code: string | null; department: string | null; notes: string | null }

export function getList(db: DB, name: string): StoredList | undefined {
  const l = db.prepare("SELECT id, name, source_path, created_at, updated_at FROM lists WHERE name = ?").get(name) as
    { id: number; name: string; source_path: string | null; created_at: string; updated_at: string } | undefined;
  if (!l) return undefined;
  const rows = db.prepare("SELECT line_no, description, qty_milli, qty_dim, needed_by, budget_code, department, notes FROM list_lines WHERE list_id = ? ORDER BY line_no").all(l.id) as LineRow[];
  return {
    id: l.id, name: l.name, sourcePath: l.source_path ?? undefined, createdAt: l.created_at, updatedAt: l.updated_at,
    lines: rows.map((r) => ({
      id: String(r.line_no), description: r.description, normalisedDescription: normaliseText(r.description),
      qty: { milli: r.qty_milli, dim: r.qty_dim }, neededBy: r.needed_by ?? undefined, budgetCode: r.budget_code ?? undefined,
      department: r.department ?? undefined, notes: r.notes ?? undefined,
    })),
  };
}

export function listNames(db: DB): { name: string; updatedAt: string; lineCount: number }[] {
  return (db.prepare(`SELECT l.name, l.updated_at, COUNT(ll.id) AS n FROM lists l LEFT JOIN list_lines ll ON ll.list_id = l.id GROUP BY l.id ORDER BY l.updated_at DESC`).all() as { name: string; updated_at: string; n: number }[])
    .map((r) => ({ name: r.name, updatedAt: r.updated_at, lineCount: r.n }));
}
