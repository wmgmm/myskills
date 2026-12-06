import type { Quantity } from "./units.js";

export type IsoDate = string; // yyyy-mm-dd

/** One line of a technician's shopping list. */
export interface LineItem {
  id: string;
  description: string;
  normalisedDescription: string;
  qty: Quantity;
  neededBy?: IsoDate | undefined;
  budgetCode?: string | undefined;
  department?: string | undefined;
  notes?: string | undefined;
}

export interface ImportError {
  row: number;
  message: string;
}

export interface ImportResult {
  lines: LineItem[];
  errors: ImportError[];
}
