import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { MIGRATIONS } from "./schema.js";

export type DB = Database.Database;

export function openDb(path: string): DB {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new Database(path);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  migrate(db);
  return db;
}

export function migrate(db: DB): void {
  const current = db.pragma("user_version", { simple: true }) as number;
  if (current >= MIGRATIONS.length) return;
  // table rebuilds need foreign keys off (the SQLite-documented way); they are checked again afterwards
  const fk = db.pragma("foreign_keys", { simple: true }) as number;
  db.pragma("foreign_keys = OFF");
  try {
    for (let v = current; v < MIGRATIONS.length; v++) {
      db.transaction(() => {
        db.exec(MIGRATIONS[v]!);
        const bad = db.pragma("foreign_key_check") as unknown[];
        if (bad.length) throw new Error(`migration ${v + 1} broke ${bad.length} references`);
        db.pragma(`user_version = ${v + 1}`);
      })();
    }
  } finally {
    if (fk) db.pragma("foreign_keys = ON");
  }
}
