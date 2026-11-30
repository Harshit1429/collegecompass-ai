import { createHash } from "crypto";
import { env } from "../../config/env";
import { Collections, db } from "../../db";
import { HttpError, notConfigured, nowIso } from "../../lib/http";

/**
 * Scrapingdog client built for credit-limited plans:
 *  - requests run through a limiter sized by SCRAPINGDOG_CONCURRENCY (no 429s from our side)
 *  - a hard credit cap (SCRAPINGDOG_CREDIT_CAP) is checked before each call
 *  - every call is written to a ledger with its credit cost
 *  - 403 (quota reached) and 401 (bad key) are never retried; transient errors retry once
 *  - responses are validated so we never store an anti-bot stub as data
 */

export type ScrapingdogEndpoint = "scrape" | "google" | "google_jobs" | "chatgpt" | "youtube/search";

export const CREDIT_COST = {
  scrapeStatic: 1,
  scrapeDynamic: 5,
  googleSearch: 5,
  googleJobs: 5,
  youtube: 5,
  /** ChatGPT Scraper API (LLM & AI). Override with SCRAPINGDOG_AI_CREDITS if your dashboard shows a different price. */
  get chatgpt() {
    return env.SCRAPINGDOG_AI_CREDITS;
  },
};

const BASE = "https://api.scrapingdog.com";
const LEDGER_DOC = "summary";

/**
 * Concurrency limiter sized to the Scrapingdog plan (SCRAPINGDOG_CONCURRENCY).
 * Requests beyond the limit wait in a FIFO queue, so we never trigger plan-level 429s.
 */
let active = 0;
const waiting: (() => void)[] = [];
async function limited<T>(task: () => Promise<T>): Promise<T> {
  if (active >= env.SCRAPINGDOG_CONCURRENCY) await new Promise<void>((r) => waiting.push(r));
  active++;
  try {
    return await task();
  } finally {
    active--;
    waiting.shift()?.();
  }
}

/** Serialises ledger read-modify-write so parallel calls never lose credit counts. */
let ledgerChain: Promise<unknown> = Promise.resolve();
function withLedger<T>(fn: () => Promise<T>): Promise<T> {
  const run = ledgerChain.then(fn, fn);
  ledgerChain = run.catch(() => undefined);
  return run;
}
/** Credits promised to in-flight requests, so parallel calls can't overshoot the cap together. */
let reserved = 0;

export async function getCreditSummary() {
  const s = await db.get<{ used: number; calls: number; lastCallAt?: string }>(Collections.creditLedger, LEDGER_DOC);
  const used = s?.used ?? 0;
  return {
    used,
    calls: s?.calls ?? 0,
    cap: env.SCRAPINGDOG_CREDIT_CAP,
    remainingUnderCap: Math.max(0, env.SCRAPINGDOG_CREDIT_CAP - used),
    lastCallAt: s?.lastCallAt ?? null,
    configured: env.scrapingdogConfigured,
  };
}

async function recordCall(entry: {
  endpoint: ScrapingdogEndpoint;
  target: string;
  credits: number;
  status: number | "network-error";
  ok: boolean;
  durationMs: number;
  triggeredBy?: string;
  note?: string;
}) {
  await withLedger(async () => {
    const summary = await getCreditSummary();
    await db.set(
      Collections.creditLedger,
      LEDGER_DOC,
      { used: summary.used + (entry.ok ? entry.credits : 0), calls: summary.calls + 1, lastCallAt: nowIso() },
      true,
    );
  });
  await db.add(Collections.scrapingJobs, { ...entry, createdAt: nowIso() });
}

interface CallOptions {
  endpoint: ScrapingdogEndpoint;
  params: Record<string, string>;
  credits: number;
  target: string;
  triggeredBy?: string;
  expect: "html" | "json";
  timeoutMs?: number;
}

async function call({ endpoint, params, credits, target, triggeredBy, expect, timeoutMs }: CallOptions): Promise<string> {
  if (!env.scrapingdogConfigured) throw notConfigured("Scrapingdog", ["SCRAPINGDOG_API_KEY"]);

  return limited(async () => {
    await withLedger(async () => {
      const summary = await getCreditSummary();
      if (summary.used + reserved + credits > summary.cap) {
        throw new HttpError(
          429,
          `Scrapingdog credit cap reached (${summary.used}/${summary.cap} used). Cached data is still available. Raise SCRAPINGDOG_CREDIT_CAP only if your plan allows it.`,
          "credit_cap_reached",
          summary,
        );
      }
      reserved += credits;
    });
    try {
    const url = new URL(`${BASE}/${endpoint}`);
    url.searchParams.set("api_key", env.SCRAPINGDOG_API_KEY!);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);

    for (let attempt = 1; attempt <= 2; attempt++) {
      const started = Date.now();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs ?? env.SCRAPINGDOG_TIMEOUT_MS);
      try {
        const res = await fetch(url, { signal: controller.signal });
        const body = await res.text();
        const durationMs = Date.now() - started;
        if (res.ok) {
          const validation = expect === "html" ? validateHtml(body) : validateJson(body);
          await recordCall({ endpoint, target, credits, status: res.status, ok: true, durationMs, triggeredBy, note: validation ?? undefined });
          if (validation) throw new HttpError(422, `Scrapingdog returned a page we cannot use: ${validation}`, "unusable_page");
          return body;
        }
        await recordCall({ endpoint, target, credits, status: res.status, ok: false, durationMs, triggeredBy });
        if (res.status === 401) throw new HttpError(502, "Scrapingdog rejected the API key.", "scrapingdog_auth");
        if (res.status === 403) throw new HttpError(429, "Scrapingdog plan request limit reached.", "scrapingdog_quota");
        if (res.status === 404) throw new HttpError(404, "The target URL was not found.", "target_not_found");
        if (res.status === 429 && attempt === 1) {
          await sleep(1500);
          continue;
        }
        if (res.status >= 500 && attempt === 1) {
          await sleep(1000);
          continue;
        }
        throw new HttpError(502, `Scrapingdog request failed (HTTP ${res.status}).`, "scrapingdog_failed");
      } catch (e) {
        if (e instanceof HttpError) throw e;
        await recordCall({ endpoint, target, credits, status: "network-error", ok: false, durationMs: Date.now() - started, triggeredBy });
        if (attempt === 1) continue;
        throw new HttpError(504, "Scrapingdog did not respond in time.", "scrapingdog_timeout");
      } finally {
        clearTimeout(timer);
      }
    }
    throw new HttpError(502, "Scrapingdog request failed.", "scrapingdog_failed");
    } finally {
      reserved -= credits;
    }
  });
}

function validateHtml(body: string): string | null {
  if (body.length < 2000) return `response too small (${body.length} bytes), likely a block page`;
  if (/captcha|access denied|attention required|are you a robot/i.test(body.slice(0, 5000))) return "anti-bot or access-denied page";
  return null;
}

function validateJson(body: string): string | null {
  try {
    JSON.parse(body);
    return null;
  } catch {
    return "response was not valid JSON";
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const hashUrl = (u: string) => createHash("sha256").update(u.trim().toLowerCase()).digest("hex").slice(0, 32);

/** Fetch a public page. Uses the 1-credit static mode unless `dynamic` is explicitly requested. */
export async function scrapePage(targetUrl: string, opts: { dynamic?: boolean; triggeredBy?: string } = {}) {
  const parsed = new URL(targetUrl);
  if (!["http:", "https:"].includes(parsed.protocol)) throw new HttpError(400, "Only http(s) URLs can be scraped.");
  return call({
    endpoint: "scrape",
    params: { url: parsed.toString(), dynamic: opts.dynamic ? "true" : "false" },
    credits: opts.dynamic ? CREDIT_COST.scrapeDynamic : CREDIT_COST.scrapeStatic,
    target: parsed.toString(),
    triggeredBy: opts.triggeredBy,
    expect: "html",
  });
}

export async function googleJobs(query: string, opts: { country?: string; triggeredBy?: string } = {}) {
  const body = await call({
    endpoint: "google_jobs",
    params: { query, country: opts.country ?? "in", domain: "google.co.in" },
    credits: CREDIT_COST.googleJobs,
    target: `google_jobs:${query}`,
    triggeredBy: opts.triggeredBy,
    expect: "json",
  });
  return JSON.parse(body) as {
    jobs_results?: {
      title?: string;
      company_name?: string;
      location?: string;
      via?: string;
      description?: string;
      extensions?: string[];
      apply_links?: { title?: string; link?: string }[];
      apply_options?: { title?: string; link?: string }[];
    }[];
  };
}

export async function googleSearch(query: string, opts: { country?: string; page?: number; triggeredBy?: string } = {}) {
  const body = await call({
    endpoint: "google",
    params: { query, country: opts.country ?? "in", domain: "google.co.in", page: String(opts.page ?? 0) },
    credits: CREDIT_COST.googleSearch,
    target: `google:${query}`,
    triggeredBy: opts.triggeredBy,
    expect: "json",
  });
  return JSON.parse(body) as { organic_results?: { title?: string; link?: string; displayed_link?: string; snippet?: string; rank?: number }[] };
}

export interface ChatgptResponse {
  conversation?: { role?: string; content?: unknown; message?: unknown; response?: unknown }[];
}

/**
 * Scrapingdog ChatGPT Scraper API: sends one prompt, returns the conversation as JSON.
 * Docs: https://www.scrapingdog.com/documentation/chatgpt-scraper-api/
 */
export async function chatgptPrompt(prompt: string, opts: { triggeredBy?: string; feature?: string } = {}) {
  const body = await call({
    endpoint: "chatgpt",
    params: { prompt },
    credits: CREDIT_COST.chatgpt,
    target: `chatgpt:${opts.feature ?? "prompt"}`,
    triggeredBy: opts.triggeredBy,
    expect: "json",
    timeoutMs: Math.max(env.SCRAPINGDOG_TIMEOUT_MS, 120_000),
  });
  return JSON.parse(body) as ChatgptResponse;
}

export interface YoutubeSearchResponse {
  video_results?: {
    title?: string;
    link?: string;
    channel?: { name?: string };
    published_date?: string;
    views?: string;
    length?: string;
    thumbnail?: { static?: string; rich?: string };
  }[];
}

/** Scrapingdog YouTube Search API. Docs: https://www.scrapingdog.com/documentation/youtube-search-api/ */
export async function youtubeSearch(query: string, opts: { language?: string; sp?: string; triggeredBy?: string } = {}) {
  const body = await call({
    endpoint: "youtube/search",
    params: { search_query: query, country: "in", language: opts.language ?? "en", ...(opts.sp ? { sp: opts.sp } : {}) },
    credits: CREDIT_COST.youtube,
    target: `youtube:${query}`,
    triggeredBy: opts.triggeredBy,
    expect: "json",
  });
  return JSON.parse(body) as YoutubeSearchResponse;
}
