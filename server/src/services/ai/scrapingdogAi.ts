import { z, type ZodType } from "zod";
import { env } from "../../config/env";
import { Collections, db } from "../../db";
import { HttpError, nowIso } from "../../lib/http";
import { chatgptPrompt, type ChatgptResponse } from "../scrapingdog/client";

/**
 * AI through Scrapingdog's ChatGPT Scraper API.
 *
 * The API takes a single prompt (GET) and returns the conversation as JSON blocks. We put the
 * instructions, a JSON Schema and the context into that prompt, pull the JSON object out of the
 * reply, repair the common gaps (missing nullable keys, numbers sent as strings) and validate it
 * with the same zod schema the rest of the app uses. Nothing unvalidated reaches students.
 */

type JsonSchema = {
  type?: string | string[];
  properties?: Record<string, JsonSchema>;
  items?: JsonSchema;
  anyOf?: JsonSchema[];
  enum?: unknown[];
  [k: string]: unknown;
};

const schemaCache = new WeakMap<object, { text: string; json: JsonSchema }>();

function jsonSchemaFor(schema: ZodType<unknown>) {
  const hit = schemaCache.get(schema);
  if (hit) return hit;
  const json = z.toJSONSchema(schema, { unrepresentable: "any" }) as JsonSchema;
  const text = JSON.stringify(json, (k, v) => (k === "$schema" || k === "additionalProperties" ? undefined : v));
  const out = { text, json };
  schemaCache.set(schema, out);
  return out;
}

/** Collects every text fragment of the assistant's reply, in order. */
export function replyText(res: ChatgptResponse): string {
  const out: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === "string") out.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      for (const key of ["text", "snippet", "content", "message", "response", "items", "code", "value"]) if (key in o) walk(o[key]);
    }
  };
  for (const m of res.conversation ?? []) if ((m.role ?? "").toLowerCase() === "assistant") walk(m.content ?? m.response ?? m.message);
  return out.join("\n").trim();
}

/** Finds the first parseable JSON object in free text (handles code fences and chatter around it). */
export function extractJson(text: string): unknown {
  const cleaned = text.replace(/```(?:json)?/gi, "");
  const starts: number[] = [];
  for (let i = 0; i < cleaned.length; i++) if (cleaned[i] === "{") starts.push(i);
  for (const start of starts.slice(0, 20)) {
    let depth = 0;
    let inStr = false;
    for (let i = start; i < cleaned.length; i++) {
      const c = cleaned[i];
      if (inStr) {
        if (c === "\\") i++;
        else if (c === '"') inStr = false;
        continue;
      }
      if (c === '"') inStr = true;
      else if (c === "{") depth++;
      else if (c === "}" && --depth === 0) {
        try {
          return JSON.parse(cleaned.slice(start, i + 1));
        } catch {
          break;
        }
      }
    }
  }
  return undefined;
}

const types = (s: JsonSchema): string[] => {
  const t = s.type ? (Array.isArray(s.type) ? s.type : [s.type]) : [];
  return [...t, ...(s.anyOf ?? []).flatMap(types)];
};
const variant = (s: JsonSchema, t: string): JsonSchema | undefined =>
  (s.type && types({ type: s.type }).includes(t) ? s : undefined) ?? s.anyOf?.find((a) => types(a).includes(t));

/** Fills gaps the model commonly leaves so strict schemas still validate. Never invents values: gaps become null or []. */
export function repair(value: unknown, s: JsonSchema): unknown {
  const t = types(s);
  if (value === undefined || value === "") {
    if (t.includes("null")) return null;
    if (t.includes("array")) return [];
    return value;
  }
  const enumValues = s.enum ?? s.anyOf?.find((a) => a.enum)?.enum;
  if (enumValues && !enumValues.includes(value)) {
    const match = enumValues.find((e) => typeof e === "string" && typeof value === "string" && e.toLowerCase() === value.toLowerCase());
    if (match !== undefined) return match;
    return t.includes("null") || s.anyOf?.some((a) => types(a).includes("null")) ? null : value;
  }
  if (typeof value === "string" && (t.includes("number") || t.includes("integer")) && !t.includes("string")) {
    const n = Number(value.replace(/[₹,\s]/g, ""));
    if (Number.isFinite(n)) return t.includes("integer") && !t.includes("number") ? Math.round(n) : n;
    return t.includes("null") ? null : value;
  }
  if (Array.isArray(value)) {
    const arr = variant(s, "array");
    return arr?.items ? value.map((v) => repair(v, arr.items!)) : value;
  }
  if (value && typeof value === "object") {
    const obj = variant(s, "object");
    if (!obj?.properties) return value;
    const out: Record<string, unknown> = {};
    for (const [k, sub] of Object.entries(obj.properties)) out[k] = repair((value as Record<string, unknown>)[k], sub);
    return out;
  }
  return value;
}

async function reserveDailyCredits() {
  if (env.SCRAPINGDOG_AI_DAILY_CREDIT_CAP === 0) return;
  const day = new Date().toISOString().slice(0, 10);
  const id = `_scrapingdog_ai_${day}`;
  const doc = await db.get<{ credits: number }>(Collections.aiUsage, id);
  const used = doc?.credits ?? 0;
  if (used + env.SCRAPINGDOG_AI_CREDITS > env.SCRAPINGDOG_AI_DAILY_CREDIT_CAP) {
    throw new HttpError(429, "Today's AI budget is used up. AI features return tomorrow; everything else keeps working.", "ai_daily_budget");
  }
  await db.set(Collections.aiUsage, id, { day, credits: used + env.SCRAPINGDOG_AI_CREDITS, updatedAt: nowIso() }, true);
}

/** The prompt travels in the query string, so keep its URL-encoded size safe too (₹ and other non-ASCII grow 3-9×). */
const MAX_ENCODED = 12_000;
function buildPrompt(header: string, user: string) {
  let budget = Math.max(800, env.SCRAPINGDOG_AI_MAX_PROMPT_CHARS - header.length);
  for (;;) {
    const body = user.length > budget ? `${user.slice(0, budget)}\n[context shortened]` : user;
    const prompt = `${header}\n\nINPUT:\n${body}`;
    if (encodeURIComponent(prompt).length <= MAX_ENCODED || budget <= 400) return prompt;
    budget = Math.floor(budget * 0.8);
  }
}

export async function scrapingdogStructured<T>(opts: { schema: ZodType<T>; system: string; user: string; feature: string; uid: string }): Promise<T> {
  const { text: schemaText, json } = jsonSchemaFor(opts.schema as ZodType<unknown>);
  const header = `${opts.system}

OUTPUT FORMAT: Reply with exactly one JSON object and nothing else: no greeting, no explanation, no markdown. It must match this JSON Schema. Use null where a value is unknown; never invent facts.
${schemaText}`;

  let lastProblem = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    await reserveDailyCredits();
    const prompt = buildPrompt(attempt === 1 ? header : `${header}\n\nYour previous reply could not be used (${lastProblem}). Return ONLY the JSON object.`, opts.user);
    const res = await chatgptPrompt(prompt, { triggeredBy: opts.uid, feature: opts.feature });
    const text = replyText(res);
    const raw = extractJson(text);
    if (raw === undefined) {
      lastProblem = "no JSON object found";
      console.warn(`[scrapingdog-ai:${opts.feature}] attempt ${attempt}: no JSON in reply (${text.slice(0, 120)})`);
      continue;
    }
    const parsed = opts.schema.safeParse(repair(raw, json));
    if (parsed.success) return parsed.data;
    lastProblem = parsed.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    console.warn(`[scrapingdog-ai:${opts.feature}] attempt ${attempt}: ${lastProblem}`);
  }
  throw new HttpError(502, "The AI returned an answer we could not use. Please try again.", "ai_invalid");
}
