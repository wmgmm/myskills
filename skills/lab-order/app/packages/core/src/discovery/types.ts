import type { Quantity } from "../units.js";
import type { ProductInput } from "../catalogue/products.js";
import type { MatchQuality } from "../match.js";

/** One lookup: a shopping-list item at one supplier. Provider-neutral. */
export interface DiscoveryJob {
  jobId: string;
  listId: number;
  lineId: string;
  description: string;
  qty: Quantity;
  itemKey: string;
  supplierId: string;
  /** the supplier's website, so a browser can be locked to it */
  domain?: string | undefined;
  estPages: number;
}

export type AgentReply =
  | { ok: true; raw: unknown }
  | { ok: false; error: "timeout" | "aborted" | "crashed" | "bad_json" | "unavailable"; detail: string };

/** The only boundary through which an LLM-driven browser is reached. In this skill the chat assistant does the browsing and saves what it read with `lab record`. */
export interface BrowserAgent {
  discover(job: DiscoveryJob, ctx: { prompt: string; signal: AbortSignal }): Promise<AgentReply>;
}

export interface PageVisit {
  url: string;
  kind: "search" | "product" | "other";
}

export type ReviewReason = "schema" | "price" | "code_pattern" | "off_domain" | "pack" | "page_not_visited" | "agent_error";

export interface ReviewItem {
  reason: ReviewReason;
  detail: string;
  raw: unknown;
}

export interface ValidCandidate {
  product: ProductInput;
  match: MatchQuality;
}

export type DiscoveryResult =
  | { status: "found"; candidates: ValidCandidate[]; rejected: ReviewItem[]; pages: PageVisit[]; warnings?: string[] }
  | { status: "not_found" | "login_required" | "blocked"; pages: PageVisit[]; rejected: ReviewItem[]; note?: string | undefined }
  | { status: "failed"; reason: string; rejected: ReviewItem[]; pages: PageVisit[] };
