import type { IsoDate } from "./types.js";

/** Accept yyyy-mm-dd, dd/mm/yyyy, dd/mm/yy, dd-mm-yyyy, dd.mm.yyyy (UK order). */
export function parseUkDate(input: string): IsoDate {
  const s = input.trim();
  let y: number, m: number, d: number;
  let r = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:T.*)?$/.exec(s);
  if (r) { y = +r[1]!; m = +r[2]!; d = +r[3]!; }
  else {
    r = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})$/.exec(s);
    if (!r) throw new Error(`Not a date: "${input}"`);
    d = +r[1]!; m = +r[2]!; y = +r[3]!; if (y < 100) y += 2000;
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) throw new Error(`Not a real date: "${input}"`);
  return dt.toISOString().slice(0, 10);
}

export function addDays(date: IsoDate, days: number): IsoDate {
  const dt = new Date(`${date}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

/** "2027-01-12" -> "12 Jan" (or "12 Jan 2027" with year) */
export function shortDate(date: IsoDate, withYear = false): string {
  const dt = new Date(`${date}T00:00:00Z`);
  return dt.toLocaleDateString("en-GB", { day: "numeric", month: "short", ...(withYear ? { year: "numeric" } : {}), timeZone: "UTC" });
}

/** "2027-01-20" -> "20/01/2027" */
export function ukDate(date: IsoDate): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(date);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : date;
}

export function todayIso(): IsoDate {
  return new Date().toISOString().slice(0, 10);
}
