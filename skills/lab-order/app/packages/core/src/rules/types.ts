import type { Quantity } from "../units.js";
import type { Pence } from "../money.js";
import type { IsoDate, LineItem } from "../types.js";
import type { MatchQuality } from "../match.js";
import type { Stock } from "../catalogue/products.js";
import type { RestrictedItem } from "../config.js";

/** One product a line could be bought as. Plain data — no database. */
export interface Candidate {
  productId: number;
  supplierId: string;
  code: string;
  name: string;
  brand?: string | undefined;
  pack: Quantity;
  unitLabel: string;
  pricePence: Pence; // per pack, ex VAT
  vatCode: string;
  stock: Stock;
  leadTimeDays?: number | undefined;
  hazardous: boolean;
  hazardClass?: string | undefined;
  sdsUrl?: string | undefined;
  imageUrl?: string | undefined;
  discontinued: boolean;
  match: MatchQuality;
  seenAt: string;
  sourceUrl?: string | undefined;
}

export interface CostedCandidate extends Candidate {
  packs: number;
  goodsPence: Pence; // packs × price
}

export type RejectCode = "restricted" | "discontinued" | "out_of_stock" | "too_late" | "unit_mismatch";

export interface Rejection {
  candidate: Candidate;
  why: RejectCode;
  text: string;
}

export type Trigger = "no_candidate" | "match_unclear" | "price_rise" | "close_call" | "no_budget_code" | "restricted";

export interface NeedsYou {
  trigger: Trigger;
  text: string;
}

export type DecidedBy = "cheapest" | "contracted" | "consolidated" | "tie_break" | "only_option" | "you";

export interface Reason {
  code: string;
  text: string;
}

export interface Pick {
  lineId: string;
  line: LineItem;
  status: "ready" | "needs_you" | "set_aside";
  chosen?: CostedCandidate | undefined;
  runnerUp?: CostedCandidate | undefined;
  /** surviving candidates in rule-3 order (cheapest first, ties broken) */
  ranked: CostedCandidate[];
  decidedBy?: DecidedBy | undefined;
  reasons: Reason[];
  needsYou: NeedsYou[];
  rejected: Rejection[];
}

export interface SupplierInfo {
  id: string;
  name: string;
  contracted: boolean;
  delivery: { chargePence: Pence; freeOverPence: Pence | null; hazardousSurchargePence: Pence; hazardousSurchargeUnknown?: boolean; freeExcludesHazardous?: boolean };
  shows?: { stock: boolean; leadTime: boolean } | undefined;
}

/** What was paid last time for an item (keyed by match-group key). */
export interface LastOrder {
  supplierId: string;
  pricePence: Pence;
  pack: Quantity;
  date: IsoDate;
}

export interface SelectInput {
  lines: LineItem[];
  candidatesByLine: Map<string, Candidate[]>;
  suppliers: SupplierInfo[];
  lastOrders: Map<string, LastOrder>;
  restricted: RestrictedItem[];
  budgetCodes: string[];
  /** VAT rate in basis points per VAT code, e.g. { S: 2000, Z: 0 } */
  vatRatesBp: Record<string, number>;
  defaultVatCode: string;
  today: IsoDate;
  /** per line id: why lookups came back empty (blocked, sign-in, untrusted), shown instead of "No supplier has this" */
  lookupNotes?: Map<string, string> | undefined;
  /** The technician's decisions per line id */
  decisions?: Map<string, LineDecisions> | undefined;
  /** supplier ids whose free-delivery tip the technician dismissed */
  ignoreFreeDelivery?: string[] | undefined;
}

export interface LineDecisions {
  choose?: number | undefined;                 // product id
  notThis?: number[] | undefined;              // product ids
  acceptPrice?: { productId: number; pricePence: number } | undefined;
  setAside?: "skip" | "later" | undefined;
  restrictedOk?: boolean | undefined;
}

export interface SupplierTotal {
  supplierId: string;
  lineCount: number;
  goodsPence: Pence;
  deliveryPence: Pence;
  surchargePence: Pence;
  vatPence: Pence;
  totalPence: Pence;
  /** some lines are hazardous but this supplier's dangerous-goods charge isn't known */
  surchargeUnknown?: boolean | undefined;
  /** pence still to spend for free delivery, when within the nudge threshold */
  toFreeDeliveryPence?: Pence | undefined;
}

export interface Flag {
  kind: "free_delivery";
  supplierId: string;
  gapPence: Pence;
  text: string;
}

export interface SelectResult {
  picks: Pick[];
  supplierTotals: SupplierTotal[];
  flags: Flag[];
}
