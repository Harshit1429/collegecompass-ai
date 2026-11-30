import { Collections, db } from "../db";
import { catalog } from "./catalog";
import { summarizeCollege } from "./facts";
import type { Opportunity } from "../types/domain";

/**
 * Lightweight lexical retrieval (BM25-style term scoring) over the platform's own records.
 * Runs in-process with no extra API cost; good enough for an MVP corpus of a few hundred records.
 * Swap for embeddings + a vector index when the corpus grows.
 */
export interface Doc {
  id: string;
  type: "college" | "course" | "skill" | "career" | "opportunity" | "degree";
  title: string;
  content: string;
  url?: string;
  /** Short human-readable summary, used when answering without AI. */
  snippet?: string;
}

const STOP = new Set("a an and are as at be by can do for from how i in is it me my of on or should the to what which with you your".split(" "));
const tokenize = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP.has(t));

let corpusCache: { at: number; docs: Doc[]; tokens: string[][] } | null = null;

async function corpus(): Promise<Doc[]> {
  const [colleges, courses, skills, careers, opps, degrees] = await Promise.all([
    catalog.colleges(),
    catalog.courses(),
    catalog.skills(),
    catalog.careerPaths(),
    db.list<Opportunity>(Collections.opportunities, { limit: 200 }),
    catalog.degrees(),
  ]);
  return [
    ...colleges.filter((c) => !c.excluded).map((c) => {
      const s = summarizeCollege(c);
      return {
        id: `college:${c.id}`,
        type: "college" as const,
        title: c.name,
        url: c.website,
        snippet: `${c.city}, ${c.institutionType === "university" ? "private university" : "affiliated college"}. BCA fee ${s.programmeFee ? `₹${s.programmeFee.toLocaleString("en-IN")}` : "not available"}${s.medianLPA ? `, median package ₹${s.medianLPA} LPA` : ""}${s.accreditation ? `, ${s.accreditation}` : ""}. Third-party figures; see sources on the college page.`,
        content: `${c.name} ${c.shortName ?? ""} ${c.city} ${c.state} programmes: ${c.courses.map((x) => x.name).join(", ")}. ${c.ownership} ${c.affiliation ?? ""} BCA fee ${s.programmeFee ?? "unknown"} INR${s.programmeFeeDerived ? " (derived)" : ""}; hostel/yr ${s.hostelAnnual ?? "unknown"}; median ${s.medianLPA ?? "unknown"} LPA; average ${s.averageLPA ?? "unknown"} LPA; highest ${s.highestLPA ?? "unknown"} LPA; scope ${s.placementScope ?? "n/a"}; accreditation ${s.accreditation ?? "unknown"}; min class 12 ${s.minClass12Percent ?? "not published"}%; conflicts: ${s.conflicts.join(", ") || "none"}; data: third-party aggregator unless marked official. ${c.summary ?? ""}`,
      };
    }),
    ...courses.map((c) => ({
      id: `course:${c.id}`,
      type: "course" as const,
      title: c.title,
      url: c.url,
      snippet: `${c.platform}. ${c.description} ${c.pricing === "free" || c.pricing === "free-audit" ? "Free to learn." : c.priceNote}`,
      content: `${c.title} on ${c.platform} by ${c.provider}. ${c.description} Skills: ${c.skills.join(", ")}. Level ${c.level}. Pricing ${c.pricing}: ${c.priceNote} Certificate: ${c.certificate}.`,
    })),
    ...skills.map((s) => ({
      id: `skill:${s.id}`,
      type: "skill" as const,
      title: s.name,
      content: `${s.name} (${s.id}): ${s.description} Tracks: ${s.tracks.join(", ")}. Prerequisites: ${s.prerequisites.join(", ") || "none"}. Typical year ${s.recommendedYear}. About ${s.estimatedHours} hours.`,
    })),
    ...careers.map((c) => ({
      id: `career:${c.id}`,
      type: "career" as const,
      title: c.title,
      snippet: c.summary,
      content: `${c.title} (${c.kind}). ${c.summary} Required skills: ${c.requiredSkills.join(", ")}. Entry roles: ${c.entryRoles.join(", ")}. Certifications: ${c.certifications.map((x) => x.name).join(", ") || "none listed"}. Further education: ${c.furtherEducation.join("; ")}.`,
    })),
    ...degrees.map((d) => ({
      id: `degree:${d.id}`,
      type: "degree" as const,
      title: `${d.name} (${d.fullName})`,
      snippet: `${d.durationYears} years. ${d.summary} Suits you if: ${d.suitsYouIf[0].toLowerCase()}.`,
      content: `${d.name} ${d.fullName}: ${d.summary} Duration: ${d.durationNote} Eligibility: ${d.eligibilityNote} Admission: ${d.admissionRoutes.join("; ")}. Typical roles: ${d.typicalRoles.join(", ")}. Higher studies: ${d.higherStudies.join(", ")}. Suits you if: ${d.suitsYouIf.join("; ")}. Think twice if: ${d.thinkTwiceIf.join("; ")}. Which course should I choose? Use the course finder.`,
    })),
    ...opps.map((o) => ({
      id: `opportunity:${o.id}`,
      type: "opportunity" as const,
      title: `${o.title} at ${o.company}`,
      url: o.applyLinks[0]?.link,
      content: `${o.kind}: ${o.title} at ${o.company}, ${o.location}. ${o.extensions.join(", ")}. Skills: ${o.skillsDetected.join(", ")}. Fetched ${o.source.fetchedAt} via Google Jobs (Scrapingdog). ${(o.description ?? "").slice(0, 400)}`,
    })),
  ];
}

export async function retrieve(query: string, k = 8): Promise<Doc[]> {
  // The corpus is rebuilt at most once a minute; tokenising thousands of colleges per question would be wasteful.
  if (!corpusCache || Date.now() - corpusCache.at > 60_000) {
    const docs = await corpus();
    corpusCache = { at: Date.now(), docs, tokens: docs.map((d) => tokenize(`${d.title} ${d.title} ${d.content}`)) };
  }
  const { docs, tokens: tokenized } = corpusCache;
  const q = tokenize(query);
  if (!q.length) return [];
  const N = docs.length;
  const avgLen = tokenized.reduce((s, t) => s + t.length, 0) / Math.max(1, N);
  const df = new Map<string, number>();
  for (const t of q) df.set(t, tokenized.filter((toks) => toks.includes(t)).length);
  const scored = docs.map((d, i) => {
    const toks = tokenized[i];
    let score = 0;
    for (const t of q) {
      const tf = toks.filter((x) => x === t).length;
      if (!tf) continue;
      const idf = Math.log(1 + (N - (df.get(t) ?? 0) + 0.5) / ((df.get(t) ?? 0) + 0.5));
      score += idf * ((tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * (toks.length / avgLen))));
    }
    return { d, score };
  });
  return scored
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map((x) => x.d);
}
