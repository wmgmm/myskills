import type { FinanceLayout } from "../config.js";
import type { OrderSheet } from "./model.js";

export function csvCell(v: string | number): string {
  const s = String(v);
  // guard against spreadsheet formula injection from supplier text
  const safe = /^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** One flat CSV: supplier columns, then the finance-layout columns, one row per line. */
export function orderSheetCsv(sheet: OrderSheet, layout: FinanceLayout): string {
  const head = ["Supplier", "Supplier account no.", ...layout.columns.map((c) => c.label)];
  const rows = [head];
  for (const r of sheet.requisitions) {
    for (const l of r.lines) {
      rows.push([r.supplier.name, r.supplier.accountNumber, ...layout.columns.map((c) => {
        const v = l.values[c.key] ?? "";
        return typeof v === "number" && (c.key === "unitPrice" || c.key === "lineTotal") ? v.toFixed(2) : String(v);
      })]);
    }
  }
  return rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
