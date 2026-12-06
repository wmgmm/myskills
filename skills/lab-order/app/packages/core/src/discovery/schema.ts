import { z } from "zod";

const url = z.string().max(2000);

export const RawCandidateSchema = z.object({
  productCode: z.string().min(1).max(64),
  name: z.string().min(1).max(300),
  priceExVat: z.union([z.string().max(32), z.number()]),
  packSize: z.union([z.string().max(32), z.number()]),
  unit: z.string().max(16),
  stock: z.enum(["in", "low", "out", "unknown"]),
  leadTimeDays: z.number().int().min(0).max(365).nullable(),
  hazard: z.string().max(300).nullable(),
  sdsUrl: url.nullable(),
  /** the main product photo (may be on an image server, e.g. a CDN) */
  imageUrl: url.nullable().optional(),
  pageUrl: url,
  pageTimestamp: z.string().max(64).nullable(),
  match: z.enum(["same", "check", "unsure"]),
}).strict();
export type RawCandidate = z.infer<typeof RawCandidateSchema>;

export const AgentOutputSchema = z.object({
  status: z.enum(["found", "not_found", "login_required", "blocked"]),
  candidates: z.array(RawCandidateSchema).max(3),
  pagesVisited: z.array(z.object({ url, kind: z.enum(["search", "product", "other"]) }).strict()).max(20),
  note: z.string().max(2000).transform((s) => s.slice(0, 200)).optional(), // commentary only: trimmed, never a reason to reject
}).strict().superRefine((o, ctx) => {
  if (o.status === "found" && o.candidates.length === 0) ctx.addIssue({ code: "custom", message: "found needs at least one candidate", path: ["candidates"] });
  if (o.status !== "found" && o.candidates.length > 0) ctx.addIssue({ code: "custom", message: `${o.status} must have no candidates`, path: ["candidates"] });
});
export type AgentOutput = z.infer<typeof AgentOutputSchema>;

/** JSON Schema for the agent's output, for providers that can enforce it. */
export const AGENT_OUTPUT_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["status", "candidates", "pagesVisited"],
  properties: {
    status: { enum: ["found", "not_found", "login_required", "blocked"] },
    note: { type: "string", maxLength: 200 },
    pagesVisited: {
      type: "array", maxItems: 20,
      items: { type: "object", additionalProperties: false, required: ["url", "kind"], properties: { url: { type: "string" }, kind: { enum: ["search", "product", "other"] } } },
    },
    candidates: {
      type: "array", maxItems: 3,
      items: {
        type: "object", additionalProperties: false,
        required: ["productCode", "name", "priceExVat", "packSize", "unit", "stock", "leadTimeDays", "hazard", "sdsUrl", "pageUrl", "pageTimestamp", "match"],
        properties: {
          productCode: { type: "string" }, name: { type: "string" }, priceExVat: { type: "string" }, packSize: { type: "string" },
          unit: { type: "string" }, stock: { enum: ["in", "low", "out", "unknown"] }, leadTimeDays: { type: ["integer", "null"] },
          hazard: { type: ["string", "null"] }, sdsUrl: { type: ["string", "null"] }, imageUrl: { type: ["string", "null"] }, pageUrl: { type: "string" },
          pageTimestamp: { type: ["string", "null"] }, match: { enum: ["same", "check", "unsure"] },
        },
      },
    },
  },
} as const;
