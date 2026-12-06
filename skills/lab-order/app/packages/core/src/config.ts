import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import { z } from "zod";
import { parsePence, type Pence } from "./money.js";

const money = z.union([z.number(), z.string()]).transform((v, ctx) => {
  try { return parsePence(v); } catch { ctx.addIssue({ code: "custom", message: `not a price: ${v}` }); return z.NEVER; }
});
const pct = z.number().min(0).max(100);

export const RulesFileSchema = z.object({
  freshDays: z.number().int().positive(),
  contractedWithinPercent: pct,
  consolidate: z.object({ maxExtraPounds: z.number().min(0), maxExtraPercent: pct }),
  freeDeliveryNudgePounds: z.number().min(0),
  /** allowance per extra supplier when the tool cuts down the number of suppliers; omit to turn it off */
  extraSupplierPounds: z.number().min(0).optional(),
  priceRisePercent: pct,
  closeCallPounds: z.number().min(0),
  priceSanity: z.object({
    minPackPounds: z.number().min(0),
    maxEachPounds: z.number().positive(),
    maxPerLitrePounds: z.number().positive(),
    maxPerKgPounds: z.number().positive(),
  }).strict().default({ minPackPounds: 0.1, maxEachPounds: 2000, maxPerLitrePounds: 400, maxPerKgPounds: 2000 }),
  pageCap: z.number().int().positive().default(100),
  supplierDelaySeconds: z.number().min(0).default(5),
  maxRetries: z.number().int().min(0).max(3).default(1),
  supplierFailureLimit: z.number().int().min(1).default(3),
}).strict();

/** Thresholds in integer basis points and pence. */
export interface RuleConfig {
  freshDays: number;
  contractedWithinBp: number;
  consolidate: { maxExtraPence: Pence; maxExtraBp: number };
  freeDeliveryNudgePence: Pence;
  extraSupplierPence?: Pence | undefined;
  priceRiseBp: number;
  closeCallPence: Pence;
  pageCap: number;
  supplierDelaySeconds: number;
  maxRetries?: number;
  supplierFailureLimit?: number;
  /** pence: minimum per pack; maximum per item, per litre, per kg */
  priceSanity: { minPackPence: Pence; maxEachPence: Pence; maxPerLitrePence: Pence; maxPerKgPence: Pence };
}

const bp = (p: number) => Math.round(p * 100);
const pence = (pounds: number) => parsePence(pounds.toFixed(2));

export function toRuleConfig(f: z.infer<typeof RulesFileSchema>): RuleConfig {
  return {
    freshDays: f.freshDays,
    contractedWithinBp: bp(f.contractedWithinPercent),
    consolidate: { maxExtraPence: pence(f.consolidate.maxExtraPounds), maxExtraBp: bp(f.consolidate.maxExtraPercent) },
    freeDeliveryNudgePence: pence(f.freeDeliveryNudgePounds),
    ...(f.extraSupplierPounds !== undefined ? { extraSupplierPence: pence(f.extraSupplierPounds) } : {}),
    priceRiseBp: bp(f.priceRisePercent),
    closeCallPence: pence(f.closeCallPounds),
    pageCap: f.pageCap,
    supplierDelaySeconds: f.supplierDelaySeconds,
    maxRetries: f.maxRetries,
    supplierFailureLimit: f.supplierFailureLimit,
    priceSanity: {
      minPackPence: pence(f.priceSanity.minPackPounds), maxEachPence: pence(f.priceSanity.maxEachPounds),
      maxPerLitrePence: pence(f.priceSanity.maxPerLitrePounds), maxPerKgPence: pence(f.priceSanity.maxPerKgPounds),
    },
  };
}

/** Any short code of letters, digits and - / . _ (used when a supplier's own code shape isn't known). */
export const GENERIC_CODE_PATTERN = "^[A-Za-z0-9][A-Za-z0-9 ./_-]{1,30}$";

/** "https://www.example.co.uk/shop" -> "www.example.co.uk" */
export function domainOf(website: string): string {
  const t = website.trim();
  try { return new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`).hostname.toLowerCase(); } catch { return t.toLowerCase(); }
}

export const SupplierSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  /** the website, as a domain or a full address */
  domain: z.string().min(3).transform(domainOf),
  /** optional: a results address with {query} (words joined by +), {queryPct} (joined by %20) or {querySlug} (joined by -); without it the browser uses the site's own search box */
  searchUrl: z.string().refine((s) => /\{query(Pct|Slug)?\}/.test(s), "must contain {query}, {queryPct} or {querySlug}").optional(),
  /** optional: the shape of this supplier's product codes; without it any short code is accepted */
  productCodePattern: z.string().refine((s) => { try { new RegExp(s); return true; } catch { return false; } }, "invalid regex").default(GENERIC_CODE_PATTERN),
  loginRequired: z.boolean().default(false),
  /** how prices are found: the technician's Chrome, the backup browser, or by hand (price list / CSV) */
  browser: z.enum(["chrome", "playwright", "manual"]).default("chrome"),
  /** what the supplier's pages show at all, so gaps read as "Breckland doesn't show stock" */
  shows: z.object({ stock: z.boolean().default(true), leadTime: z.boolean().default(true) }).default({ stock: true, leadTime: true }),
  contracted: z.boolean().default(false),
  accountNumber: z.string().default(""),
  defaultLeadTimeDays: z.number().int().min(0).optional(),
  delivery: z.object({
    /** "unknown" until someone checks the supplier's delivery terms */
    chargePounds: z.union([z.literal("unknown"), money]).default("unknown"),
    freeOverPounds: money.nullable().optional(),
    /** "unknown" when the supplier charges dangerous goods per box or by postcode */
    hazardousSurchargePounds: z.union([z.literal("unknown"), money]).default(0),
    /** true when free delivery is lost if the order has hazardous goods (e.g. "free delivery does not apply" to chemical orders) */
    freeExcludesHazardous: z.boolean().default(false),
  }).default({ chargePounds: "unknown", hazardousSurchargePounds: "unknown", freeExcludesHazardous: false }),
  notes: z.string().optional(),
  /** what someone browsing this site has learnt (how to read prices, pop-ups to ignore...); handed to the browsing agent with each lookup */
  siteTips: z.array(z.string()).default([]),
  /** real codes seen on the site; each must match productCodePattern */
  observedCodes: z.array(z.string()).default([]),
  /** date someone read the supplier's terms of use (yyyy-mm-dd) */
  termsReviewed: z.string().optional(),
  /** how to read this supplier's own price list (CSV or Excel) */
  priceList: z.object({
    columns: z.object({ code: z.string(), name: z.string(), price: z.string(), pack: z.string().optional(), unit: z.string().optional() }),
    sheet: z.string().optional(),
    priceIncludesVat: z.boolean().default(false),
  }).optional(),
}).superRefine((s, ctx) => {
  let re: RegExp | undefined;
  try { re = new RegExp(s.productCodePattern); } catch { return; }
  s.observedCodes.forEach((c, i) => { if (!re!.test(c)) ctx.addIssue({ code: "custom", path: ["observedCodes", i], message: `"${c}" does not match productCodePattern` }); });
});
export type SupplierConfigInput = z.input<typeof SupplierSchema>;

export interface Supplier {
  id: string;
  name: string;
  domain: string;
  searchUrl?: string | undefined;
  productCodePattern: string;
  loginRequired: boolean;
  browser: "chrome" | "playwright" | "manual";
  shows: { stock: boolean; leadTime: boolean };
  contracted: boolean;
  accountNumber: string;
  defaultLeadTimeDays?: number | undefined;
  delivery: { chargePence: Pence; freeOverPence: Pence | null; hazardousSurchargePence: Pence; hazardousSurchargeUnknown: boolean; chargeUnknown: boolean; freeExcludesHazardous: boolean };
  notes?: string | undefined;
  siteTips: string[];
  observedCodes: string[];
  termsReviewed?: string | undefined;
  priceList?: { columns: { code: string; name: string; price: string; pack?: string | undefined; unit?: string | undefined }; sheet?: string | undefined; priceIncludesVat: boolean } | undefined;
}

export function toSupplier(s: z.infer<typeof SupplierSchema>): Supplier {
  return {
    id: s.id, name: s.name, domain: s.domain, searchUrl: s.searchUrl,
    productCodePattern: s.productCodePattern, loginRequired: s.loginRequired, browser: s.browser, shows: s.shows,
    contracted: s.contracted, accountNumber: s.accountNumber,
    defaultLeadTimeDays: s.defaultLeadTimeDays, notes: s.notes, siteTips: s.siteTips, observedCodes: s.observedCodes, termsReviewed: s.termsReviewed, priceList: s.priceList,
    delivery: {
      chargePence: s.delivery.chargePounds === "unknown" ? 0 : s.delivery.chargePounds,
      chargeUnknown: s.delivery.chargePounds === "unknown",
      freeOverPence: s.delivery.freeOverPounds ?? null,
      hazardousSurchargePence: s.delivery.hazardousSurchargePounds === "unknown" ? 0 : s.delivery.hazardousSurchargePounds,
      hazardousSurchargeUnknown: s.delivery.hazardousSurchargePounds === "unknown",
      freeExcludesHazardous: s.delivery.freeExcludesHazardous,
    },
  };
}

const field = z.object({ key: z.string(), label: z.string() });
export const FinanceLayoutSchema = z.object({
  header: z.array(field),
  columns: z.array(field).min(1),
  vatCodes: z.record(z.string(), pct),
  defaultVatCode: z.string(),
  defaults: z.object({
    requestedBy: z.string(),
    department: z.string(),
    costCentre: z.string(),
    deliveryAddress: z.string(),
  }),
}).refine((l) => l.defaultVatCode in l.vatCodes, { message: "defaultVatCode must be one of vatCodes", path: ["defaultVatCode"] });
export type FinanceLayout = z.infer<typeof FinanceLayoutSchema>;

export const BudgetCodesSchema = z.object({
  codes: z.array(z.object({ code: z.string(), name: z.string(), department: z.string(), nominal: z.string() })),
});
export type BudgetCode = z.infer<typeof BudgetCodesSchema>["codes"][number];

export const RestrictedSchema = z.object({
  items: z.array(z.object({
    name: z.string(),
    pattern: z.string().refine((s) => { try { new RegExp(s, "i"); return true; } catch { return false; } }, "invalid regex"),
    note: z.string().default(""),
  })),
});
export type RestrictedItem = z.infer<typeof RestrictedSchema>["items"][number];

export interface AppConfig {
  root: string;
  rules: RuleConfig;
  layout: FinanceLayout;
  budgetCodes: BudgetCode[];
  restricted: RestrictedItem[];
  suppliers: Supplier[];
}

export class ConfigError extends Error {}

function readYaml<T extends z.ZodType>(path: string, schema: T): z.infer<T> {
  if (!existsSync(path)) throw new ConfigError(`${path}: file not found`);
  let data: unknown;
  try { data = parseYaml(readFileSync(path, "utf8")); } catch (e) { throw new ConfigError(`${path}: not valid YAML (${(e as Error).message})`); }
  const r = schema.safeParse(data);
  if (!r.success) {
    const first = r.error.issues[0]!;
    const key = first.path.join(".") || "(root)";
    throw new ConfigError(`${path}: ${key}: ${first.message}`);
  }
  return r.data;
}

export function loadSuppliers(dir: string): Supplier[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)).sort()
    .map((f) => toSupplier(readYaml(join(dir, f), SupplierSchema)));
}

export function loadConfig(root: string): AppConfig {
  return {
    root,
    rules: toRuleConfig(readYaml(join(root, "config/rules.yaml"), RulesFileSchema)),
    layout: readYaml(join(root, "config/finance-layout.yaml"), FinanceLayoutSchema),
    // LAB_BUDGET_CODES points at another codes file (used for testing)
    budgetCodes: readYaml(join(root, process.env.LAB_BUDGET_CODES && existsSync(join(root, process.env.LAB_BUDGET_CODES)) ? process.env.LAB_BUDGET_CODES : "config/budget-codes.yaml"), BudgetCodesSchema).codes,
    restricted: readYaml(join(root, "config/restricted.yaml"), RestrictedSchema).items,
    // LAB_SUPPLIERS_DIR points at another suppliers folder (used for testing)
    suppliers: loadSuppliers(join(root, process.env.LAB_SUPPLIERS_DIR && existsSync(join(root, process.env.LAB_SUPPLIERS_DIR)) ? process.env.LAB_SUPPLIERS_DIR : "suppliers")),
  };
}

/**
 * A new supplier from just a name and website. Search address, code shape and delivery terms start unknown:
 * the browser uses the site's own search box and the order sheet says delivery is not known yet.
 */
export function newSupplier(name: string, website: string, taken: string[]): { supplier: Supplier; yaml: string } {
  const n = name.trim();
  if (!n) throw new ConfigError("Give the supplier a name");
  const domain = domainOf(website);
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain)) throw new ConfigError(`"${website}" doesn't look like a website address`);
  const base = n.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "supplier";
  let id = base, i = 2;
  while (taken.includes(id)) id = `${base}-${i++}`;
  const data = { id, name: n, domain, loginRequired: false, browser: "chrome", notes: `Added ${new Date().toISOString().slice(0, 10)}. Delivery charges not checked yet: add them under delivery when known.` };
  const r = SupplierSchema.safeParse(data);
  if (!r.success) throw new ConfigError(r.error.issues[0]!.message);
  const yaml = [
    `id: ${id}`, `name: ${JSON.stringify(n)}`, `domain: ${domain}`,
    `# searchUrl: "https://${domain}/search?q={query}"   # optional: speeds up searches`,
    `loginRequired: false`, `browser: chrome`,
    `delivery:`, `  chargePounds: unknown`, `  hazardousSurchargePounds: unknown`, `  # freeOverPounds: 100`,
    `notes: ${JSON.stringify(data.notes)}`, ``,
  ].join("\n");
  return { supplier: toSupplier(r.data), yaml };
}
