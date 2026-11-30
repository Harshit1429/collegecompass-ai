import { z, type ZodType } from "zod";
import { env } from "../../config/env";
import { HttpError } from "../../lib/http";
import { extractJson, repair } from "./scrapingdogAi";

/**
 * Google Gemini API (generateContent, REST). Structured output: responseMimeType=application/json
 * plus responseJsonSchema built from the same zod schema the app validates with.
 * Docs: https://ai.google.dev/gemini-api/docs/generate-content/structured-output
 */

const BASE = `${process.env.GEMINI_BASE_URL ?? "https://generativelanguage.googleapis.com/v1beta"}/models`;
type Json = Record<string, unknown>;

let workingModel: string | null = null;
let schemaSupported = true;

function candidates() {
  return [...new Set([workingModel, env.GEMINI_MODEL, "gemini-flash-latest", "gemini-2.5-flash"].filter(Boolean) as string[])];
}

interface GeminiResponse {
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string; groundingMetadata?: { groundingChunks?: { web?: { uri?: string; title?: string } }[]; webSearchQueries?: string[] } }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { totalTokenCount?: number };
  error?: { code?: number; message?: string; status?: string };
}

async function post(model: string, body: Json, timeoutMs: number) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${BASE}/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY! },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const data = (await res.json().catch(() => ({}))) as GeminiResponse;
    return { status: res.status, data };
  } catch (e) {
    if ((e as Error).name === "AbortError") throw new HttpError(504, "The AI took too long to answer. Please try again.", "ai_timeout");
    throw new HttpError(502, "Could not reach the AI service. Check the internet connection and try again.", "ai_unreachable");
  } finally {
    clearTimeout(timer);
  }
}

/** Sends a request, trying fallback model names if the configured one doesn't exist for this key. */
async function generate(body: Json, timeoutMs = 45_000) {
  let last: { status: number; data: GeminiResponse } | null = null;
  for (const model of candidates()) {
    const r = await post(model, body, timeoutMs);
    if (r.status === 404 || (r.status === 400 && /model|not found|not supported/i.test(r.data.error?.message ?? "") && !/schema/i.test(r.data.error?.message ?? ""))) {
      last = r;
      continue;
    }
    if (r.status === 200) workingModel = model;
    return r;
  }
  return last!;
}

function fail(r: { status: number; data: GeminiResponse }): never {
  const msg = r.data.error?.message ?? "";
  console.warn(`[gemini] ${r.status} ${msg.slice(0, 200)}`);
  if (r.status === 429) throw new HttpError(429, "The AI is handling a lot of requests. Try again in a minute.", "ai_busy");
  if (r.status === 400 && /api key/i.test(msg)) throw new HttpError(503, "The AI key is not valid. Check GEMINI_API_KEY.", "ai_key");
  if (r.status === 403) throw new HttpError(503, "The AI key is not allowed to use the Gemini API. Check GEMINI_API_KEY.", "ai_key");
  throw new HttpError(502, "The AI could not answer right now. Please try again.", "ai_error");
}

const textOf = (d: GeminiResponse) =>
  (d.candidates?.[0]?.content?.parts ?? [])
    .filter((p) => !p.thought)
    .map((p) => p.text ?? "")
    .join("")
    .trim();

const schemaCache = new WeakMap<object, Json>();
function jsonSchema(schema: ZodType<unknown>): Json {
  const hit = schemaCache.get(schema);
  if (hit) return hit;
  const raw = z.toJSONSchema(schema, { unrepresentable: "any" }) as Json;
  delete raw.$schema;
  schemaCache.set(schema, raw);
  return raw;
}

export async function geminiStructured<T>(opts: { schema: ZodType<T>; system: string; user: string; feature: string; maxTokens?: number }): Promise<T> {
  const js = jsonSchema(opts.schema as ZodType<unknown>);
  const build = (withSchema: boolean, nudge = ""): Json => ({
    systemInstruction: { parts: [{ text: withSchema ? opts.system : `${opts.system}\n\nReply with one JSON object matching this JSON Schema, and nothing else:\n${JSON.stringify(js)}` }] },
    contents: [{ role: "user", parts: [{ text: opts.user + nudge }] }],
    generationConfig: {
      temperature: 0.4,
      maxOutputTokens: Math.max(2048, (opts.maxTokens ?? 2500) * 2),
      responseMimeType: "application/json",
      ...(withSchema ? { responseJsonSchema: js } : {}),
    },
  });

  let nudge = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    let r = await generate(build(schemaSupported, nudge));
    if (r.status === 400 && schemaSupported && /schema|responseJsonSchema|response_json_schema/i.test(r.data.error?.message ?? "")) {
      console.warn(`[gemini] schema not accepted for ${opts.feature}; using prompt-described schema. ${r.data.error?.message?.slice(0, 160)}`);
      schemaSupported = false;
      r = await generate(build(false, nudge));
    }
    if (r.status !== 200) fail(r);
    if (r.data.promptFeedback?.blockReason) throw new HttpError(422, "The AI declined to answer that. Try rephrasing.", "ai_blocked");
    const text = textOf(r.data);
    let raw: unknown;
    try {
      raw = JSON.parse(text);
    } catch {
      raw = extractJson(text);
    }
    if (raw !== undefined) {
      const parsed = opts.schema.safeParse(repair(raw, js as never));
      if (parsed.success) return parsed.data;
      nudge = `\n\n(Your previous answer did not match the schema: ${parsed.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`).join("; ")}. Return valid JSON.)`;
      console.warn(`[gemini:${opts.feature}] attempt ${attempt}: ${nudge.trim()}`);
    } else {
      nudge = "\n\n(Return only valid JSON.)";
      console.warn(`[gemini:${opts.feature}] attempt ${attempt}: no JSON (${r.data.candidates?.[0]?.finishReason}) ${text.slice(0, 120)}`);
    }
  }
  throw new HttpError(502, "The AI returned an answer we could not use. Please try again.", "ai_invalid");
}

export interface GroundedResult {
  text: string;
  sources: { url: string; title: string }[];
  queries: string[];
}

/** Gemini with Google Search grounding: answers from live web results and reports the pages it used. */
export async function geminiGrounded(prompt: string, timeoutMs = 60_000): Promise<GroundedResult> {
  const r = await generate(
    {
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      tools: [{ google_search: {} }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 4096 },
    },
    timeoutMs,
  );
  if (r.status !== 200) fail(r);
  const meta = r.data.candidates?.[0]?.groundingMetadata;
  return {
    text: textOf(r.data),
    sources: (meta?.groundingChunks ?? []).map((c) => ({ url: c.web?.uri ?? "", title: c.web?.title ?? "" })).filter((s) => s.url),
    queries: meta?.webSearchQueries ?? [],
  };
}

export const geminiModelInUse = () => workingModel ?? env.GEMINI_MODEL;
