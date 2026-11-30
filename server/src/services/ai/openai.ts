import OpenAI from "openai";
import { zodResponseFormat } from "openai/helpers/zod";
import type { ZodType } from "zod";
import { env } from "../../config/env";
import { Collections, db } from "../../db";
import { HttpError, notConfigured, nowIso } from "../../lib/http";

let client: OpenAI | null = null;
const getClient = () => {
  if (!env.openaiConfigured) throw notConfigured("OpenAI", ["OPENAI_API_KEY"]);
  return (client ??= new OpenAI({ apiKey: env.OPENAI_API_KEY, timeout: 60_000, maxRetries: 1 }));
};

/** Shared rules injected into every prompt so services stay consistent about honesty. */
export const GROUNDING_RULES = `
You are the intelligence layer of CollegeCompass AI, a student guidance platform used in India.
Rules you must follow:
- Use ONLY facts present in the provided CONTEXT for fees, packages, dates, eligibility, prices, deadlines, job openings and statistics. Never invent numbers, dates, prices, URLs, colleges, courses or openings.
- When a needed fact is missing from CONTEXT, say plainly that it is not available yet and suggest where to verify it (the official website).
- Third-party (aggregator) figures must be described as "reported by <source>", not as official.
- Never guarantee admission, placement, employment or salary.
- Be warm, practical and specific to the student's profile. Use Indian Rupee (₹) and lakh notation.
`.trim();

async function checkAndCountUsage(uid: string, feature: string, tokens?: number) {
  const day = new Date().toISOString().slice(0, 10);
  const id = `${uid}_${day}`;
  const doc = await db.get<{ requests: number; tokens: number; byFeature?: Record<string, number> }>(Collections.aiUsage, id);
  if (tokens === undefined) {
    if ((doc?.requests ?? 0) >= env.OPENAI_DAILY_REQUEST_LIMIT_PER_USER) {
      throw new HttpError(429, "You have reached today's AI request limit. It resets at midnight UTC.", "ai_limit");
    }
    return;
  }
  await db.set(
    Collections.aiUsage,
    id,
    {
      uid,
      day,
      requests: (doc?.requests ?? 0) + 1,
      tokens: (doc?.tokens ?? 0) + tokens,
      byFeature: { ...(doc?.byFeature ?? {}), [feature]: (doc?.byFeature?.[feature] ?? 0) + 1 },
      updatedAt: nowIso(),
    },
    true,
  );
}

export interface StructuredCall<T> {
  schema: ZodType<T>;
  name: string;
  system: string;
  user: string;
  uid: string;
  feature: string;
  maxTokens?: number;
}

/** Calls the model with a strict JSON schema and returns validated, typed output. */
export async function structured<T>({ schema, name, system, user, uid, feature, maxTokens = 2500 }: StructuredCall<T>): Promise<T> {
  const openai = getClient();
  await checkAndCountUsage(uid, feature);
  try {
    const completion = await openai.chat.completions.parse({
      model: env.OPENAI_MODEL,
      messages: [
        { role: "system", content: `${GROUNDING_RULES}\n\n${system}` },
        { role: "user", content: user },
      ],
      response_format: zodResponseFormat(schema as any, name),
      max_completion_tokens: maxTokens,
    });
    await checkAndCountUsage(uid, feature, completion.usage?.total_tokens ?? 0);
    const msg = completion.choices[0]?.message;
    if (msg?.refusal) throw new HttpError(422, "The AI declined this request.", "ai_refusal");
    if (!msg?.parsed) throw new HttpError(502, "The AI returned an incomplete answer. Please try again.", "ai_invalid");
    return msg.parsed as T;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    const status = (e as { status?: number }).status;
    console.error(`[openai:${feature}]`, (e as Error).message);
    if (status === 401) throw new HttpError(502, "OpenAI rejected the API key.", "openai_auth");
    if (status === 429) throw new HttpError(429, "OpenAI rate limit or quota reached. Try again shortly.", "openai_rate_limit");
    throw new HttpError(502, "The AI service is temporarily unavailable.", "openai_failed");
  }
}

/** Compact JSON for prompts: drops nulls/empties to save tokens. */
export function compact(value: unknown): string {
  return JSON.stringify(value, (_k, v) => {
    if (v === null || v === undefined || v === "") return undefined;
    if (Array.isArray(v) && v.length === 0) return undefined;
    return v;
  });
}
