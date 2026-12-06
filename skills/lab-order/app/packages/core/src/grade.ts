import { normaliseText } from "./units.js";

export type Grade = "AR" | "LR" | "technical" | "pure" | "food" | "bacteriological";

const LABEL: Record<Grade, string> = { AR: "AR (analytical)", LR: "LR (lab reagent)", technical: "technical grade", pure: "pure", food: "food grade", bacteriological: "bacteriological grade" };

const RULES: [RegExp, Grade][] = [
  [/\b(ar|analar|analytical( reagent)?|acs|ph ?eur)\b/, "AR"],
  [/\b(lr|lab(oratory)? reagent|gpr|general purpose( reagent)?)\b/, "LR"],
  [/\b(tech(nical)?( grade)?)\b/, "technical"],
  [/\b(food grade|fcc|e\d{3})\b/, "food"],
  [/\b(bacteriological|microbiolog(y|ical)( grade)?)\b/, "bacteriological"],
  [/\bpure\b/, "pure"],
];

/** The grade named in a description or product name, if any. */
export function gradeOf(text: string): Grade | undefined {
  const t = normaliseText(text);
  for (const [re, g] of RULES) if (re.test(t)) return g;
  return undefined;
}

export function gradeLabel(g: Grade): string { return LABEL[g]; }

/** Grades worth asking about even when the list doesn't name one. */
const NOTABLE: Grade[] = ["technical", "food", "bacteriological"];

/** A sentence for the technician when the grade differs or is notable, else undefined. */
export function gradeNote(lineText: string, productName: string): string | undefined {
  const want = gradeOf(lineText), have = gradeOf(productName);
  if (!have) return undefined;
  if (want && want !== have) return `Check the grade: you asked for ${gradeLabel(want)}, this is ${gradeLabel(have)}`;
  if (!want && NOTABLE.includes(have)) return `Check the grade: this is ${gradeLabel(have)}`;
  return undefined;
}
