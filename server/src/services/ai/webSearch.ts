import { env } from "../../config/env";
import { HttpError } from "../../lib/http";
import { geminiGrounded, type GroundedResult } from "./geminiAi";
import { isModelMissing, openaiClient, openaiError, openaiModels, rememberOpenaiModel } from "./llm";

/**
 * Live web research with sources. OpenAI: Responses API with the hosted `web_search` tool
 * (citations arrive as url_citation annotations). Gemini: Google Search grounding.
 */
export async function webSearch(prompt: string, feature = "web-search"): Promise<GroundedResult> {
  if (env.webSearchProvider === "openai") return openaiWeb(prompt, feature);
  if (env.webSearchProvider === "gemini") return geminiGrounded(prompt);
  throw new HttpError(503, "Web research is not available right now.", "web_search_unavailable");
}

interface Annot { type?: string; url?: string; title?: string }
interface OutItem { type?: string; content?: { type?: string; text?: string; annotations?: Annot[] }[]; action?: { query?: string } }

async function openaiWeb(prompt: string, feature: string): Promise<GroundedResult> {
  const openai = openaiClient();
  let lastErr: unknown;
  for (const model of openaiModels()) {
    try {
      const reasoning = /^(gpt-5|gpt-6|o\d)/i.test(model);
      const res = await openai.responses.create(
        {
          model,
          tools: [{ type: "web_search" }],
          input: prompt,
          ...(reasoning ? { reasoning: { effort: "low" as const } } : {}),
        },
        { timeout: 90_000 },
      );
      rememberOpenaiModel(model);
      const output = (res.output ?? []) as OutItem[];
      const sources = output
        .flatMap((o) => o.content ?? [])
        .flatMap((c) => c.annotations ?? [])
        .filter((a) => a.type === "url_citation" && a.url)
        .map((a) => {
          let title = a.title ?? "";
          try {
            title = new URL(a.url!).hostname.replace(/^www\./, "");
          } catch {
            /* keep title */
          }
          return { url: a.url!.replace(/[?&]utm_source=openai$/, ""), title };
        });
      const queries = output.filter((o) => o.type === "web_search_call").map((o) => o.action?.query ?? "").filter(Boolean);
      return { text: res.output_text ?? "", sources, queries };
    } catch (e) {
      if (isModelMissing(e)) {
        lastErr = e;
        continue;
      }
      openaiError(e, feature);
    }
  }
  openaiError(lastErr, feature);
}
