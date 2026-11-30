import { PROGRAMMES } from "../../seed/india";
import type { extractionSchema } from "../ai/services";
import type { z } from "zod";

/**
 * Rule-based fact extraction, used when OpenAI is not configured (or as a cheap first pass).
 * It only reports a value when the page states it in a recognisable pattern, and always
 * returns the line it came from as the evidence quote. Ambiguous amounts (no "per year",
 * "per semester" or "total") are skipped rather than guessed.
 */
type Result = z.infer<typeof extractionSchema>;
type Fact = Result["facts"][number];

const AMOUNT = /(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?)\s*(lakhs?|lacs?|l\b)?|\b(\d+(?:\.\d+)?)\s*(lakhs?|lacs?)\b|([\d]{1,3}(?:,\d{2,3})+)(?!\s*%)/gi;
const PER_YEAR = /per\s*(annum|year)|annual|yearly|p\.?\s?a\.?\b|\/\s*(year|yr)/i;
const PER_SEM = /per\s*sem|semester|\/\s*sem/i;
const TOTAL = /total|entire|whole\s+(course|programme|program)|course\s+fee|programme\s+fee|program\s+fee/i;

const words = (s: string, n = 25) => s.replace(/\s+/g, " ").trim().split(" ").slice(0, n).join(" ");

function amounts(line: string): number[] {
  const out: number[] = [];
  for (const m of line.matchAll(AMOUNT)) {
    const raw = (m[1] ?? m[3] ?? m[5] ?? "").replace(/,/g, "");
    let v = Number(raw);
    if (!Number.isFinite(v) || v <= 0) continue;
    if (m[2] || m[4]) v = v * 100000; // "1.5 lakh"
    out.push(Math.round(v));
  }
  return out;
}

function programmeIn(text: string) {
  return PROGRAMMES.find((p) => p.aliases.test(text)) ?? null;
}

export function ruleExtract(text: string, links: { url: string; label: string }[]): Result {
  const facts: Fact[] = [];
  const seen = new Set<string>();
  const push = (f: Fact) => {
    const key = `${f.field}|${f.programme}|${f.numericValue ?? f.textValue}`;
    if (!seen.has(key)) {
      seen.add(key);
      facts.push(f);
    }
  };
  const base = { reportingPeriod: null as string | null, scopeNote: null as string | null, textValue: null as string | null, numericValue: null as number | null, programme: null as string | null };

  // Tables: header row gives context ("Fee per year") to every data row.
  const tables = [...text.matchAll(/\[TABLE \d+\]\n([\s\S]*?)(?=\n\n\[TABLE|\n*$)/g)].map((m) => m[1].split("\n").filter(Boolean));
  const tableLines = tables.flatMap((rows) => rows.slice(1).map((r) => ({ line: r, context: rows[0] })));
  const plainLines = text.split("\n").filter((l) => !l.includes(" | ")).map((line) => ({ line, context: "" }));

  for (const { line, context } of [...tableLines, ...plainLines]) {
    if (line.length > 600) continue;
    const ctx = `${context} ${line}`;
    const year = ctx.match(/\b(20[1-3]\d)\s*[-–/]\s*(\d{2,4})\b/)?.[0] ?? null;

    // Fees: a programme and an amount on the same row, with a clear period.
    const prog = programmeIn(line);
    if (prog && /fee|tuition|₹|rs\.?|inr/i.test(ctx)) {
      const vals = amounts(line).filter((v) => v >= 2000);
      if (vals.length) {
        const v = vals[0];
        const quote = words(line);
        if (PER_SEM.test(ctx)) push({ ...base, field: "course.annualFee", programme: prog.name, numericValue: v * 2, evidenceQuote: quote, reportingPeriod: year, scopeNote: "Stated per semester; annual = 2 × semester fee" });
        else if (PER_YEAR.test(ctx)) push({ ...base, field: "course.annualFee", programme: prog.name, numericValue: v, evidenceQuote: quote, reportingPeriod: year });
        else if (TOTAL.test(ctx)) push({ ...base, field: "course.totalFee", programme: prog.name, numericValue: v, evidenceQuote: quote, reportingPeriod: year });
      }
    }

    // Minimum Class 12 percentage for a programme.
    if (prog && /10\s*\+\s*2|12th|class\s*(xii|12)|intermediate|senior secondary/i.test(line)) {
      const pct = line.match(/(\d{2}(?:\.\d)?)\s*%/);
      if (pct) push({ ...base, field: "course.minClass12Percent", programme: prog.name, numericValue: Number(pct[1]), evidenceQuote: words(line) });
    }

    // Placement packages.
    for (const m of line.matchAll(/(highest|average|avg\.?|median)\s+(?:annual\s+)?(?:package|ctc|salary)[^0-9₹]{0,25}(?:₹|rs\.?|inr)?\s*([\d.]+)\s*(lpa|lakhs?|lacs?|l\b)/gi)) {
      const kind = m[1].toLowerCase();
      const field = kind.startsWith("high") ? "placements.highestLPA" : kind === "median" ? "placements.medianLPA" : "placements.averageLPA";
      push({ ...base, field, numericValue: Number(m[2]), evidenceQuote: words(line), reportingPeriod: year, scopeNote: "Institution-wide unless the page says otherwise" });
    }

    // NAAC grade.
    const naac = line.match(/NAAC[^.\n]{0,50}?\b(A\+\+|A\+|A|B\+\+|B\+|B)(?=[\s,.)]|$)/);
    if (naac) push({ ...base, field: "accreditation", textValue: `NAAC ${naac[1]}`, evidenceQuote: words(line) });

    // Year established.
    const est = line.match(/\b(?:established|founded|estd\.?|since)\s*(?:in\s*)?((?:18|19|20)\d{2})\b/i);
    if (est) push({ ...base, field: "establishedYear", numericValue: Number(est[1]), evidenceQuote: words(line) });
  }

  const usefulLinks = links
    .filter((l) => /fee|placement|admission|bca|b\.?tech|mca|mba|bba|course|program/i.test(`${l.label} ${l.url}`))
    .slice(0, 5)
    .map((l) => ({ url: l.url, why: l.label }));

  return { pageAbout: "Extracted with rule-based patterns (no AI)", isOfficialCollegeSite: true, facts: facts.slice(0, 40), usefulLinks };
}
