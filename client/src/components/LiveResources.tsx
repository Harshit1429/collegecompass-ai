import { useQuery } from "@tanstack/react-query";
import { Award, ExternalLink, ListVideo, PlayCircle } from "lucide-react";
import { get } from "@/lib/api";
import { cx } from "@/lib/format";

interface VideoCourse { id: string; kind: "video" | "playlist"; title: string; channel: string; url: string; thumbnail: string; durationMinutes: number | null; views: number | null; itemCount: number | null }
interface WebCourse { title: string; platform: string; url: string; pricing: "free" | "paid" | "free-audit" | "subscription"; price: string | null; certificate: boolean | null; level: string | null; summary: string | null }
interface Resources { topic: string; youtube: VideoCourse[]; youtubeSource: string; web: WebCourse[]; available: { youtube: boolean; web: boolean } }

const compact = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${Math.round(n / 1e3)}K` : String(n));
const length = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ""}`.trim() : `${m} min`);
const PRICING: Record<WebCourse["pricing"], { label: string; cls: string }> = {
  free: { label: "Free", cls: "chip-forest" },
  "free-audit": { label: "Free to audit", cls: "chip-forest" },
  paid: { label: "Paid", cls: "chip-gold" },
  subscription: { label: "Subscription", cls: "chip-gold" },
};

export function useResources(params: { skill?: string; topic?: string; lang?: "en" | "hi" }, enabled = true) {
  return useQuery({
    queryKey: ["learning", params],
    queryFn: () => get<Resources>("/learning/resources", { ...params }),
    enabled: enabled && !!(params.skill || (params.topic && params.topic.length >= 2)),
    staleTime: 30 * 60_000,
    retry: 1,
  });
}

/** Free YouTube courses and certificate courses for a skill or topic, fetched live and cached. */
export function LiveResources({ skill, topic, lang = "en", budget = null, compactView = false }: { skill?: string; topic?: string; lang?: "en" | "hi"; budget?: number | null; compactView?: boolean }) {
  const q = useResources({ skill, topic, lang });
  if (q.isLoading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" aria-busy>
        {Array.from({ length: 4 }, (_, i) => <div key={i} className="h-44 animate-pulse rounded-xl bg-stone-50" />)}
      </div>
    );
  }
  if (q.error || !q.data) return <p className="text-sm text-slate">Live course suggestions couldn't load right now.</p>;
  const { youtube, web } = q.data;
  const free = web.filter((c) => c.pricing === "free" || c.pricing === "free-audit");
  const paid = web.filter((c) => c.pricing === "paid" || c.pricing === "subscription");
  if (!youtube.length && !web.length) return <p className="text-sm text-slate">No live suggestions found for this topic yet.</p>;
  return (
    <div className="space-y-5">
      {youtube.length > 0 && (
        <section>
          <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink"><PlayCircle className="h-4 w-4 text-danger" /> Free on YouTube</h4>
          <ul className={cx("grid gap-3", compactView ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-4")}>
            {youtube.slice(0, compactView ? 4 : 8).map((v) => (
              <li key={v.id}>
                <a href={v.url} target="_blank" rel="noreferrer" className="group block overflow-hidden rounded-xl border border-stone bg-white hover:border-brand">
                  <div className="relative aspect-video bg-stone-50">
                    {v.thumbnail && <img src={v.thumbnail} alt="" loading="lazy" className="h-full w-full object-cover" onError={(e) => { e.currentTarget.style.display = "none"; }} />}
                    <span className="absolute bottom-1.5 right-1.5 rounded bg-ink/80 px-1.5 py-0.5 text-[11px] font-semibold text-white">
                      {v.kind === "playlist" ? <span className="inline-flex items-center gap-1"><ListVideo className="h-3 w-3" />{v.itemCount ? `${v.itemCount} lessons` : "Playlist"}</span> : v.durationMinutes ? length(v.durationMinutes) : "Video"}
                    </span>
                  </div>
                  <div className="p-3">
                    <p className="line-clamp-2 text-[13px] font-semibold leading-snug text-ink group-hover:text-brand">{v.title}</p>
                    <p className="mt-1 text-xs text-slate">{v.channel}{v.views ? ` · ${compact(v.views)} views` : ""}</p>
                  </div>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
      {(paid.length > 0 || free.length > 0) && (
        <section>
          <h4 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink"><Award className="h-4 w-4 text-brand" /> Courses with certificates</h4>
          <ul className="divide-y divide-stone rounded-xl border border-stone bg-white">
            {[...free, ...paid].map((c) => (
              <li key={c.url} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <a href={c.url} target="_blank" rel="noreferrer" className="text-sm font-semibold text-ink hover:text-brand">{c.title}</a>
                    <span className={PRICING[c.pricing].cls}>{PRICING[c.pricing].label}{c.price ? ` · ${c.price}` : ""}</span>
                    {c.certificate && <span className="chip-neutral">Certificate</span>}
                  </div>
                  <p className="mt-0.5 text-xs text-slate">{c.platform}{c.level ? ` · ${c.level}` : ""}</p>
                  {c.summary && !compactView && <p className="mt-1 max-w-prose text-[13px] text-slate">{c.summary}</p>}
                </div>
                <a href={c.url} target="_blank" rel="noreferrer" className="btn-outline btn-sm shrink-0">Open <ExternalLink className="h-3.5 w-3.5" /></a>
              </li>
            ))}
          </ul>
          {paid.length > 0 && budget === 0 && <p className="mt-2 text-xs text-slate">Your learning budget is ₹0, so start with the free options; paid ones are listed in case a certificate matters for you.</p>}
          {paid.length > 0 && <p className="mt-1 text-xs text-slate">Prices change often. Check the live price on the course page.</p>}
        </section>
      )}
    </div>
  );
}
