import { z } from "zod";
import { env } from "../config/env";
import { Collections, db } from "../db";
import { HttpError, nowIso } from "../lib/http";
import { webSearch } from "./ai/webSearch";
import { extractJson } from "./ai/scrapingdogAi";
import { hashUrl, youtubeSearch } from "./scrapingdog/client";

/**
 * Live learning resources for a skill or topic:
 *  - Free video courses from the YouTube Data API v3 (full-course videos and playlists), with views and length.
 *  - Paid and free certificate courses found by AI web search, each with its course page link.
 * Results are cached for a week per topic so the daily YouTube quota and AI calls stay small.
 */

export interface VideoCourse {
  id: string;
  kind: "video" | "playlist";
  title: string;
  channel: string;
  url: string;
  thumbnail: string;
  publishedAt: string;
  durationMinutes: number | null;
  views: number | null;
  itemCount: number | null;
}

export interface WebCourse {
  title: string;
  platform: string;
  url: string;
  pricing: "free" | "paid" | "free-audit" | "subscription";
  price: string | null;
  certificate: boolean | null;
  level: string | null;
  summary: string | null;
}

const WEEK = 7 * 24 * 3600_000;

async function cached<T>(key: string, maxAge: number, load: () => Promise<T>): Promise<{ data: T; fetchedAt: string }> {
  const id = hashUrl(key);
  const hit = await db.get<{ data: T; fetchedAt: string }>(Collections.searchCache, id);
  if (hit && Date.now() - Date.parse(hit.fetchedAt) < maxAge) return hit;
  const data = await load();
  const row = { key, data, fetchedAt: nowIso() };
  // Empty answers are not cached, so a temporary failure doesn't hide resources for a week.
  if (!Array.isArray(data) || data.length) await db.set(Collections.searchCache, id, row);
  return row;
}

const isoMinutes = (iso?: string) => {
  const m = iso?.match(/P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return null;
  return (+(m[1] ?? 0)) * 1440 + (+(m[2] ?? 0)) * 60 + (+(m[3] ?? 0)) + Math.round(+(m[4] ?? 0) / 60);
};

async function yt<T>(path: string, params: Record<string, string>): Promise<T> {
  const url = new URL(`https://www.googleapis.com/youtube/v3/${path}`);
  for (const [k, v] of Object.entries({ ...params, key: env.YOUTUBE_API_KEY! })) url.searchParams.set(k, v);
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), 15_000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    const body = (await res.json()) as T & { error?: { message?: string } };
    if (!res.ok) {
      console.warn(`[youtube] ${res.status} ${body.error?.message}`);
      throw new HttpError(res.status === 403 ? 503 : 502, res.status === 403 ? "YouTube search is unavailable right now (quota or key)." : "YouTube search failed.", "youtube_error");
    }
    return body;
  } finally {
    clearTimeout(t);
  }
}

interface YtSearch { items?: { id: { videoId?: string; playlistId?: string }; snippet: { title: string; channelTitle: string; publishedAt: string; thumbnails?: Record<string, { url: string }> } }[] }
interface YtVideos { items?: { id: string; contentDetails?: { duration?: string }; statistics?: { viewCount?: string } }[] }
interface YtPlaylists { items?: { id: string; contentDetails?: { itemCount?: number } }[] }

const decode = (s: string) => s.replace(/&amp;/g, "&").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">");

async function youtubeCourses(topic: string, lang: "en" | "hi"): Promise<VideoCourse[]> {
  const q = `${topic} full course${lang === "hi" ? " in Hindi" : ""}`;
  const base = { part: "snippet", q, maxResults: "8", regionCode: "IN", relevanceLanguage: lang, safeSearch: "strict" };
  const [videos, playlists] = await Promise.all([
    yt<YtSearch>("search", { ...base, type: "video", videoDuration: "long", order: "relevance" }),
    yt<YtSearch>("search", { ...base, type: "playlist", maxResults: "5" }),
  ]);
  const vIds = (videos.items ?? []).map((i) => i.id.videoId).filter(Boolean) as string[];
  const pIds = (playlists.items ?? []).map((i) => i.id.playlistId).filter(Boolean) as string[];
  const [vd, pd] = await Promise.all([
    vIds.length ? yt<YtVideos>("videos", { part: "contentDetails,statistics", id: vIds.join(",") }) : Promise.resolve({ items: [] } as YtVideos),
    pIds.length ? yt<YtPlaylists>("playlists", { part: "contentDetails", id: pIds.join(",") }) : Promise.resolve({ items: [] } as YtPlaylists),
  ]);
  const vMeta = new Map((vd.items ?? []).map((v) => [v.id, v]));
  const pMeta = new Map((pd.items ?? []).map((p) => [p.id, p]));
  const thumb = (t?: Record<string, { url: string }>) => t?.medium?.url ?? t?.high?.url ?? t?.default?.url ?? "";
  const out: VideoCourse[] = [
    ...(videos.items ?? []).filter((i) => i.id.videoId).map((i) => {
      const m = vMeta.get(i.id.videoId!);
      return {
        id: i.id.videoId!,
        kind: "video" as const,
        title: decode(i.snippet.title),
        channel: decode(i.snippet.channelTitle),
        url: `https://www.youtube.com/watch?v=${i.id.videoId}`,
        thumbnail: thumb(i.snippet.thumbnails),
        publishedAt: i.snippet.publishedAt,
        durationMinutes: isoMinutes(m?.contentDetails?.duration),
        views: m?.statistics?.viewCount ? Number(m.statistics.viewCount) : null,
        itemCount: null,
      };
    }),
    ...(playlists.items ?? []).filter((i) => i.id.playlistId).map((i) => ({
      id: i.id.playlistId!,
      kind: "playlist" as const,
      title: decode(i.snippet.title),
      channel: decode(i.snippet.channelTitle),
      url: `https://www.youtube.com/playlist?list=${i.id.playlistId}`,
      thumbnail: thumb(i.snippet.thumbnails),
      publishedAt: i.snippet.publishedAt,
      durationMinutes: null,
      views: null,
      itemCount: pMeta.get(i.id.playlistId!)?.contentDetails?.itemCount ?? null,
    })),
  ];
  // Real courses: at least 45 minutes, or a playlist with 8+ lessons. Most-watched first.
  return out
    .filter((c) => (c.kind === "video" ? (c.durationMinutes ?? 0) >= 45 : (c.itemCount ?? 0) >= 8))
    .sort((a, b) => (b.views ?? 0) - (a.views ?? 0) || (b.itemCount ?? 0) - (a.itemCount ?? 0))
    .slice(0, 8);
}

const webSchema = z.object({
  courses: z
    .array(
      z.object({
        title: z.string(),
        platform: z.string(),
        url: z.string(),
        pricing: z.string().nullish(),
        price: z.string().nullish(),
        certificate: z.boolean().nullish().catch(null),
        level: z.string().nullish(),
        summary: z.string().nullish(),
      }),
    )
    .catch([]),
});

const normPricing = (p?: string | null): WebCourse["pricing"] => {
  const t = (p ?? "").toLowerCase();
  if (/audit/.test(t)) return "free-audit";
  if (/subscri|plus|membership/.test(t)) return "subscription";
  if (/free/.test(t)) return "free";
  return "paid";
};

async function webCourses(topic: string): Promise<WebCourse[]> {
  const res = await webSearch(`Use Google Search to find the best online courses for learning "${topic}" for an Indian college student.
Include 4 to 5 paid courses with a certificate (for example Coursera, Udemy, edX, Great Learning, Scaler, NPTEL certificate, Simplilearn, upGrad, Infosys Springboard) and 2 to 3 free ones (for example freeCodeCamp, NPTEL, Microsoft Learn, Google, Kaggle, MDN, The Odin Project).
For each give the course page URL you found, the platform, whether it is free / free to audit / paid / subscription, the price in INR only if the page states it, whether a certificate is offered, the level, and a one sentence summary.
Do not invent courses, prices or links.
Reply with only JSON: {"courses":[{"title":"","platform":"","url":"https://...","pricing":"paid","price":null,"certificate":true,"level":"beginner","summary":""}]}`);
  const parsed = webSchema.safeParse(extractJson(res.text));
  if (!parsed.success) return [];
  return parsed.data.courses
    .filter((c) => /^https?:\/\//.test(c.url) && !/vertexaisearch|google\.com\/search|youtube\.com/.test(c.url))
    .slice(0, 9)
    .map((c) => ({
      title: c.title.slice(0, 160),
      platform: c.platform.slice(0, 60),
      url: c.url,
      pricing: normPricing(c.pricing),
      price: c.price?.slice(0, 60) || null,
      certificate: c.certificate ?? null,
      level: c.level?.slice(0, 30) || null,
      summary: c.summary?.slice(0, 280) || null,
    }));
}

const clockMinutes = (len?: string) => {
  if (!len) return null;
  const parts = len.split(":").map(Number);
  if (parts.some((n) => Number.isNaN(n))) return null;
  const [h, m, sec] = parts.length === 3 ? parts : [0, parts[0] ?? 0, parts[1] ?? 0];
  return h * 60 + m + Math.round(sec / 60);
};
const viewCount = (v?: string) => {
  if (!v) return null;
  const t = v.toLowerCase().replace(/,/g, "");
  const m = t.match(/([\d.]+)\s*([kmb])?/);
  if (!m) return null;
  return Math.round(parseFloat(m[1]) * ({ k: 1e3, m: 1e6, b: 1e9 }[m[2] as "k" | "m" | "b"] ?? 1));
};

/** YouTube through Scrapingdog's YouTube Search API (5 credits per search, cached a week per topic). */
async function youtubeViaScrapingdog(topic: string, lang: "en" | "hi"): Promise<VideoCourse[]> {
  const query = `${topic} full course${lang === "hi" ? " in Hindi" : ""}`;
  // "EgIYAg==" is YouTube's "longer than 20 minutes" filter.
  const data = await youtubeSearch(query, { language: lang, sp: "EgIYAg==" });
  return (data.video_results ?? [])
    .map((v): VideoCourse | null => {
      const id = v.link?.match(/[?&]v=([\w-]{6,})/)?.[1];
      if (!id || !v.title) return null;
      return {
        id,
        kind: "video",
        title: v.title.slice(0, 160),
        channel: v.channel?.name ?? "YouTube",
        url: `https://www.youtube.com/watch?v=${id}`,
        thumbnail: v.thumbnail?.static ?? `https://i.ytimg.com/vi/${id}/mqdefault.jpg`,
        publishedAt: v.published_date ?? "",
        durationMinutes: clockMinutes(v.length),
        views: viewCount(v.views),
        itemCount: null,
      };
    })
    .filter((c): c is VideoCourse => !!c && (c.durationMinutes ?? 0) >= 45)
    .sort((a, b) => (b.views ?? 0) - (a.views ?? 0))
    .slice(0, 8);
}

/** YouTube via AI web search when neither a YouTube key nor Scrapingdog is configured. */
async function youtubeViaSearch(topic: string, lang: "en" | "hi"): Promise<VideoCourse[]> {
  const res = await webSearch(`Use Google Search to find 6 popular, complete free YouTube courses (full-course videos or playlists) to learn "${topic}"${lang === "hi" ? " in Hindi" : ""}.
Give the YouTube URL you found, the title and the channel. Do not invent links.
Reply with only JSON: {"videos":[{"title":"","channel":"","url":"https://www.youtube.com/..."}]}`);
  const parsed = z.object({ videos: z.array(z.object({ title: z.string(), channel: z.string().nullish(), url: z.string() })).catch([]) }).safeParse(extractJson(res.text));
  if (!parsed.success) return [];
  return parsed.data.videos
    .map((v) => {
      const vid = v.url.match(/[?&]v=([\w-]{6,})|youtu\.be\/([\w-]{6,})/);
      const list = v.url.match(/[?&]list=([\w-]{6,})/);
      if (!vid && !list) return null;
      const id = (vid?.[1] ?? vid?.[2] ?? list![1])!;
      return {
        id,
        kind: vid ? ("video" as const) : ("playlist" as const),
        title: v.title.slice(0, 160),
        channel: v.channel ?? "YouTube",
        url: v.url,
        thumbnail: vid ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : "",
        publishedAt: "",
        durationMinutes: null,
        views: null,
        itemCount: null,
      };
    })
    .filter(Boolean) as VideoCourse[];
}

export async function learningResources(topic: string, opts: { lang?: "en" | "hi"; include?: ("youtube" | "web")[] } = {}) {
  const lang = opts.lang ?? "en";
  const include = opts.include ?? ["youtube", "web"];
  const t = topic.trim().slice(0, 80);
  const [youtube, web] = await Promise.all([
    include.includes("youtube") && (env.youtubeConfigured || env.scrapingdogConfigured || env.webSearchConfigured)
      ? cached(`yt:${lang}:${t.toLowerCase()}`, WEEK, () =>
          env.youtubeConfigured ? youtubeCourses(t, lang) : env.scrapingdogConfigured ? youtubeViaScrapingdog(t, lang).then((r) => (r.length || !env.webSearchConfigured ? r : youtubeViaSearch(t, lang))) : youtubeViaSearch(t, lang),
        ).catch((e) => {
          console.warn(`[learning] youtube ${t}: ${(e as Error).message}`);
          return null;
        })
      : null,
    include.includes("web") && env.webSearchConfigured
      ? cached(`webcourses:${t.toLowerCase()}`, WEEK, () => webCourses(t)).catch((e) => {
          console.warn(`[learning] web ${t}: ${(e as Error).message}`);
          return null;
        })
      : null,
  ]);
  return {
    topic: t,
    youtube: youtube?.data ?? [],
    youtubeSource: env.youtubeConfigured ? "YouTube Data API" : env.scrapingdogConfigured ? "Scrapingdog YouTube Search" : "Web search",
    web: web?.data ?? [],
    fetchedAt: youtube?.fetchedAt ?? web?.fetchedAt ?? nowIso(),
    available: { youtube: env.youtubeConfigured || env.scrapingdogConfigured || env.webSearchConfigured, web: env.webSearchConfigured },
  };
}
