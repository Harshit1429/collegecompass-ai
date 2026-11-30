import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Cell, Legend, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Check, HelpCircle, X } from "lucide-react";
import { get, post } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cx } from "@/lib/format";
import { AXIS, GRID, keepOrder, SERIES, SINGLE, TOOLTIP } from "@/lib/chart";
import { Button, ErrorNote, Field, PageHeader, Panel, PanelTitle, Select, Tabs, Toggle } from "@/components/ui";

type Stream = "pcm" | "pcb" | "commerce-maths" | "commerce" | "arts";
type Dim = "math" | "coding" | "theory" | "industry" | "business" | "research";
interface Degree {
  id: string; name: string; fullName: string; durationYears: number; durationNote: string; summary: string;
  eligibility: Record<Stream, "yes" | "check" | "no">; eligibilityNote: string; admissionRoutes: string[];
  profile: Record<Dim, number>; entranceCompetitiveness: number; typicalRoles: string[]; higherStudies: string[];
  suitsYouIf: string[]; thinkTwiceIf: string[]; collegesInCatalogue: boolean;
}
interface Ranked { degreeId: string; score: number; eligibility: "yes" | "check" | "no"; eligibilityExplanation: string; criteria: { key: string; label: string; score: number; weight: number; explanation: string }[]; degree: Degree; collegeCount: number }
interface FinderResult { you: Record<Dim, number>; method: string; results: Ranked[]; aiStatus: string; narrative: null | { summary: string; perCourse: { degreeId: string; whyItFits: string; watchOut: string }[]; questionsToAskYourself: string[]; nextStep: string } }

const STREAMS: [Stream, string][] = [["pcm", "Science with Maths (PCM)"], ["pcb", "Science without Maths (PCB)"], ["commerce-maths", "Commerce with Maths"], ["commerce", "Commerce without Maths"], ["arts", "Arts / Humanities"]];
const INTERESTS: [string, string][] = [["coding", "Writing code"], ["apps", "Building apps and websites"], ["data", "Working with data"], ["maths", "Solving maths problems"], ["business", "Business and money"], ["people", "Working with people"], ["research", "Reading and research"]];
const GOALS: [string, string][] = [["job-early", "Start working soon after graduating"], ["engineering", "Become a software engineer"], ["higher-studies", "Go for a master's or research"], ["business", "Management or my own business"], ["not-sure", "Not sure yet"]];
const DIMS: [Dim, string][] = [["math", "Maths"], ["coding", "Programming"], ["theory", "Theory"], ["industry", "Hands-on"], ["business", "Business"], ["research", "Research"]];

export default function CourseFinder({ inApp = false }: { inApp?: boolean }) {
  const base = inApp ? "/app" : "";
  const { me } = useAuth();
  const degrees = useQuery({ queryKey: ["degrees"], queryFn: () => get<{ results: Degree[] }>("/degrees") });
  const [a, setA] = useState({
    stream: "pcm" as Stream,
    mathComfort: 3,
    interests: ["apps"] as string[],
    goal: "job-early",
    prefersThreeYears: false,
    avoidCompetitiveEntrance: false,
  });
  const run = useMutation({ mutationFn: () => post<FinderResult>("/course-finder", { ...a, class12Percent: me?.profile?.academic.class12Percent ?? null }) });
  const [picked, setPicked] = useState<string[]>([]);
  const [view, setView] = useState<"fit" | "profile">("fit");
  const toggleInterest = (k: string) => setA((s) => ({ ...s, interests: s.interests.includes(k) ? s.interests.filter((x) => x !== k) : [...s.interests, k] }));

  const results = run.data?.results ?? [];
  const compareIds = picked.length >= 2 ? picked : results.slice(0, 3).map((r) => r.degreeId);
  const compareDegrees = compareIds.map((id) => (results.find((r) => r.degreeId === id)?.degree ?? degrees.data?.results.find((d) => d.id === id))).filter(Boolean) as Degree[];
  const ai = new Map(run.data?.narrative?.perCourse.map((p) => [p.degreeId, p]) ?? []);

  const radar = useMemo(
    () => DIMS.map(([k, label]) => Object.fromEntries([["dim", label], ["You", run.data?.you[k] ?? 0], ...compareDegrees.map((d) => [d.name, d.profile[k]])])),
    [run.data, compareDegrees],
  );
  const fitData = results.map((r) => ({ name: r.degree.name, score: r.score, eligibility: r.eligibility }));

  return (
    <div className={cx(!inApp && "mx-auto max-w-6xl px-5 py-12")}>
      <PageHeader title="Which course should I choose?" lead="Not sure between BCA, BTech, BSc, BBA or BCom? Answer six questions and see how each degree fits you, with the reasoning and charts to compare them." />

      <div className="grid gap-8 lg:grid-cols-[360px_1fr]">
        <Panel className="self-start lg:sticky lg:top-6">
          <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); run.mutate(); setPicked([]); }}>
            <Field label="1. Your Class 12 stream">
              <Select value={a.stream} onChange={(e) => setA({ ...a, stream: e.target.value as Stream })}>
                {STREAMS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </Select>
            </Field>
            <div>
              <p className="label">2. How comfortable are you with maths?</p>
              <div className="grid grid-cols-5 gap-1.5" role="radiogroup" aria-label="Maths comfort">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button type="button" key={n} role="radio" aria-checked={a.mathComfort === n} onClick={() => setA({ ...a, mathComfort: n })}
                    className={cx("h-10 rounded border text-sm font-semibold", a.mathComfort === n ? "border-navy bg-navy text-ivory" : "border-stone bg-white text-ink hover:border-slate-300")}>{n}</button>
                ))}
              </div>
              <p className="hint flex justify-between"><span>Avoid it</span><span>Love it</span></p>
            </div>
            <div>
              <p className="label">3. What do you enjoy? Pick any</p>
              <div className="flex flex-wrap gap-1.5">
                {INTERESTS.map(([k, l]) => (
                  <button type="button" key={k} aria-pressed={a.interests.includes(k)} onClick={() => toggleInterest(k)}
                    className={cx("rounded border px-3 py-1.5 text-[13px]", a.interests.includes(k) ? "border-forest bg-forest text-ivory" : "border-stone bg-white text-ink hover:border-slate-300")}>{l}</button>
                ))}
              </div>
            </div>
            <Field label="4. What do you want after graduating?">
              <Select value={a.goal} onChange={(e) => setA({ ...a, goal: e.target.value })}>
                {GOALS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </Select>
            </Field>
            <div className="space-y-3">
              <p className="label">5–6. Practical limits</p>
              <Toggle checked={a.prefersThreeYears} onChange={(v) => setA({ ...a, prefersThreeYears: v })} label="I'd prefer a 3-year degree" />
              <Toggle checked={a.avoidCompetitiveEntrance} onChange={(v) => setA({ ...a, avoidCompetitiveEntrance: v })} label="I'd rather avoid tough entrance exams" />
            </div>
            <Button type="submit" className="w-full" loading={run.isPending}>Show my best-fit courses</Button>
          </form>
          <ErrorNote error={run.error ?? degrees.error} className="mt-4" />
        </Panel>

        <div className="min-w-0 space-y-6">
          {!run.data && <Intro degrees={degrees.data?.results ?? []} />}
          {run.data && (
            <>
              {run.data.narrative ? (
                <Panel className="border-navy/20">
                  <p className="max-w-prose font-serif text-[1.15rem] leading-relaxed text-navy">{run.data.narrative.summary}</p>
                  {run.data.narrative.questionsToAskYourself.length > 0 && (
                    <div className="mt-4">
                      <p className="text-sm font-semibold text-navy">Questions to ask yourself</p>
                      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">{run.data.narrative.questionsToAskYourself.map((q) => <li key={q}>{q}</li>)}</ul>
                    </div>
                  )}
                  <p className="mt-3 text-sm text-forest">{run.data.narrative.nextStep}</p>
                </Panel>
              ) : (
                <p className="text-sm text-slate">
                  {run.data.aiStatus === "sign-in-required" ? <>Scores below are calculated without AI. <Link to="/register" className="link">Create an account</Link> for a personal explanation.</> : run.data.aiStatus === "not-configured" ? "Scores below are calculated without AI. AI explanations switch on when the server has an OpenAI key." : "Scores below are calculated without AI."}
                </p>
              )}

              <Panel>
                <PanelTitle
                  sub={view === "fit" ? "Higher is a better fit for your answers. Faded bars are usually not open to your stream." : "Your answers as a profile, against CollegeCompass editorial ratings (1–5) of how much each degree emphasises each area."}
                  action={<Tabs value={view} onChange={setView} options={[{ value: "fit", label: "Fit scores" }, { value: "profile", label: "You vs courses" }]} />}
                >
                  {view === "fit" ? "How well each course fits you" : "Profile comparison"}
                </PanelTitle>
                {view === "fit" ? (
                  <div className="h-72">
                    <ResponsiveContainer>
                      <BarChart data={fitData} layout="vertical" margin={{ left: 8, right: 28 }} barCategoryGap="22%">
                        <CartesianGrid horizontal={false} stroke={GRID} />
                        <XAxis type="number" domain={[0, 100]} tick={AXIS} axisLine={false} tickLine={false} />
                        <YAxis type="category" dataKey="name" tick={{ ...AXIS, fill: "#202C36" }} axisLine={false} tickLine={false} width={124} />
                        <Tooltip {...TOOLTIP} formatter={(v) => [`${v}/100`, "Fit"]} />
                        <Bar dataKey="score" radius={[0, 4, 4, 0]} label={{ position: "right", fill: "#202C36", fontSize: 12 }}>
                          {fitData.map((d) => <Cell key={d.name} fill={SINGLE} fillOpacity={d.eligibility === "no" ? 0.25 : 1} />)}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <div className="h-80">
                    <ResponsiveContainer>
                      <RadarChart data={radar} outerRadius="72%">
                        <PolarGrid stroke={GRID} />
                        <PolarAngleAxis dataKey="dim" tick={{ ...AXIS, fill: "#202C36" }} />
                        <PolarRadiusAxis domain={[0, 5]} tick={false} axisLine={false} />
                        <Radar name="You" dataKey="You" stroke="#172B3A" strokeWidth={2.5} strokeDasharray="5 3" fill="#172B3A" fillOpacity={0.06} isAnimationActive={false} />
                        {compareDegrees.map((d, i) => (
                          <Radar key={d.id} name={d.name} dataKey={d.name} stroke={SERIES[i]} strokeWidth={2} fill={SERIES[i]} fillOpacity={0.06} dot={{ r: 3, fill: SERIES[i], stroke: "#fff", strokeWidth: 2 }} isAnimationActive={false} />
                        ))}
                        <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} itemSorter={keepOrder(["You", ...compareDegrees.map((d) => d.name)])} />
                        <Tooltip {...TOOLTIP} />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>
                )}
                <details className="mt-3 text-xs text-slate">
                  <summary className="cursor-pointer font-semibold text-navy">How the fit is calculated</summary>
                  <p className="mt-1 max-w-prose">{run.data.method}</p>
                </details>
              </Panel>

              <ol className="space-y-4">
                {results.map((r, i) => (
                  <ResultRow key={r.degreeId} r={r} rank={i + 1} ai={ai.get(r.degreeId)} base={base} picked={picked.includes(r.degreeId)}
                    onPick={() => setPicked((p) => (p.includes(r.degreeId) ? p.filter((x) => x !== r.degreeId) : p.length >= 4 ? p : [...p, r.degreeId]))} />
                ))}
              </ol>

              {compareDegrees.length >= 2 && <CompareTable degrees={compareDegrees} you={run.data.you} stream={a.stream} custom={picked.length >= 2} />}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function Intro({ degrees }: { degrees: Degree[] }) {
  return (
    <Panel>
      <PanelTitle sub="Answer the questions to rank these for you.">Courses covered</PanelTitle>
      <ul className="divide-y divide-stone">
        {degrees.map((d) => (
          <li key={d.id} className="grid gap-1 py-3 sm:grid-cols-[160px_1fr]">
            <p className="font-semibold text-navy">{d.name} <span className="text-xs font-normal text-slate">{d.durationYears} yrs</span></p>
            <p className="text-sm text-ink">{d.summary}</p>
          </li>
        ))}
      </ul>
      <p className="mt-4 text-xs text-slate">Course ratings are CollegeCompass editorial judgements about each programme's typical focus, not statistics. Every college sets its own eligibility and admission rules.</p>
    </Panel>
  );
}

const ELIG = {
  yes: { icon: Check, cls: "chip-forest", label: "Your stream is usually accepted" },
  check: { icon: HelpCircle, cls: "chip-gold", label: "Depends on the college" },
  no: { icon: X, cls: "chip-rust", label: "Usually not open to your stream" },
} as const;

function ResultRow({ r, rank, ai, base, picked, onPick }: { r: Ranked; rank: number; ai?: { whyItFits: string; watchOut: string }; base: string; picked: boolean; onPick: () => void }) {
  const [open, setOpen] = useState(rank === 1);
  const d = r.degree;
  const E = ELIG[r.eligibility];
  return (
    <li className={cx("panel panel-pad", r.eligibility === "no" && "opacity-70")}>
      <div className="flex flex-wrap items-start gap-4">
        <span className="num w-6 pt-1 font-serif text-xl text-bronze">{rank}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <h3 className="font-serif text-xl">{d.name}</h3>
              <p className="text-xs text-slate">{d.fullName}. {d.durationYears} years.</p>
            </div>
            <div className="flex items-center gap-3">
              <span className={cx("chip", E.cls)}><E.icon className="h-3 w-3" />{E.label}</span>
              <span className="num"><span className="text-2xl font-semibold text-navy">{r.score}</span><span className="text-xs text-slate">/100</span></span>
            </div>
          </div>
          <p className="mt-2 max-w-prose text-sm">{ai?.whyItFits ?? d.summary}</p>
          {ai?.watchOut && <p className="mt-1 text-sm text-bronze">{ai.watchOut}</p>}
          <div className="mt-3 flex flex-wrap items-center gap-4 text-xs">
            <button className="font-semibold text-teal" onClick={() => setOpen((o) => !o)} aria-expanded={open}>{open ? "Hide details" : "Why this score"}</button>
            <label className="inline-flex items-center gap-1.5 text-slate"><input type="checkbox" className="accent-[#172B3A]" checked={picked} onChange={onPick} /> Compare</label>
            {d.collegesInCatalogue ? (
              <Link to={`${base}/colleges`} className="link">See {r.collegeCount} {d.name} colleges</Link>
            ) : (
              <span className="text-slate">College data for {d.name} is coming soon</span>
            )}
          </div>
          {open && (
            <div className="mt-4 grid gap-6 border-t border-stone pt-4 md:grid-cols-2">
              <ul className="space-y-2.5">
                {r.criteria.map((c) => (
                  <li key={c.key} className="text-xs">
                    <span className="flex justify-between font-semibold text-navy"><span>{c.label}</span><span className="num">{c.score} × {c.weight}%</span></span>
                    <span className="text-slate">{c.explanation}</span>
                  </li>
                ))}
                <li className="text-xs"><span className="font-semibold text-navy">Eligibility</span><span className="block text-slate">{r.eligibilityExplanation}</span></li>
              </ul>
              <div className="space-y-2 text-xs">
                <p><span className="font-semibold text-forest">Suits you if: </span>{d.suitsYouIf.join("; ")}.</p>
                <p><span className="font-semibold text-rust">Think twice if: </span>{d.thinkTwiceIf.join("; ")}.</p>
                <p><span className="font-semibold text-navy">Typical roles: </span>{d.typicalRoles.join(", ")}.</p>
                <p><span className="font-semibold text-navy">After this: </span>{d.higherStudies.join(", ")}.</p>
                <p><span className="font-semibold text-navy">Admission: </span>{d.admissionRoutes.join("; ")}.</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </li>
  );
}

function CompareTable({ degrees, you, stream, custom }: { degrees: Degree[]; you: Record<Dim, number>; stream: Stream; custom: boolean }) {
  const barData = DIMS.map(([k, label]) => Object.fromEntries([["dim", label], ["You", you[k]], ...degrees.map((d) => [d.name, d.profile[k]])]));
  return (
    <Panel>
      <PanelTitle sub={custom ? "Your selection." : "Your top three. Tick Compare on any course to change this."}>Side-by-side comparison</PanelTitle>
      <div className="h-72">
        <ResponsiveContainer>
          <BarChart data={barData} margin={{ left: 0, right: 8 }} barGap={2} barCategoryGap="22%">
            <CartesianGrid vertical={false} stroke={GRID} />
            <XAxis dataKey="dim" tick={AXIS} axisLine={false} tickLine={false} />
            <YAxis domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} tick={AXIS} axisLine={false} tickLine={false} width={24} />
            <Tooltip {...TOOLTIP} />
            <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 12 }} itemSorter={keepOrder(["You", ...degrees.map((d) => d.name)])} />
            <Bar dataKey="You" fill="#A3ADB5" radius={[4, 4, 0, 0]} />
            {degrees.map((d, i) => <Bar key={d.id} dataKey={d.name} fill={SERIES[i]} radius={[4, 4, 0, 0]} />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <p className="mb-4 text-xs text-slate">Grey bars are your answers. Coloured bars are editorial ratings of each degree (1–5).</p>
      <div className="overflow-x-auto">
        <table className="table-base min-w-[640px]">
          <thead><tr><th className="w-40">Parameter</th>{degrees.map((d, i) => <th key={d.id}><span className="inline-flex items-center gap-2 text-navy"><span className="h-2 w-2 rounded-full" style={{ background: SERIES[i] }} />{d.name}</span></th>)}</tr></thead>
          <tbody>
            {([
              ["Duration", (d: Degree) => d.durationNote],
              ["Your stream", (d: Degree) => ELIG[d.eligibility[stream]].label],
              ["Eligibility", (d: Degree) => d.eligibilityNote],
              ["Admission", (d: Degree) => d.admissionRoutes.join("; ")],
              ["Entrance difficulty", (d: Degree) => ["", "Low", "Moderate", "Moderate", "High", "Very high"][d.entranceCompetitiveness]],
              ["Typical roles", (d: Degree) => d.typicalRoles.join(", ")],
              ["Further study", (d: Degree) => d.higherStudies.join(", ")],
              ["Fees", (d: Degree) => (d.collegesInCatalogue ? "See sourced fees on each college page" : "Not yet collected; check college websites")],
            ] as [string, (d: Degree) => string][]).map(([label, fn]) => (
              <tr key={label}><td className="text-slate">{label}</td>{degrees.map((d) => <td key={d.id} className="text-[13px]">{fn(d)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-slate">General guidance; every college sets its own eligibility, entrance and fees. Confirm on the official website.</p>
    </Panel>
  );
}
