import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Globe2, Star } from "lucide-react";
import { del, get, post } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { cx, dateShort } from "@/lib/format";
import { Button, ErrorNote, Field, Input, Panel, PanelTitle, Select, Textarea } from "@/components/ui";

const ASPECTS = [
  ["academics", "Academics"],
  ["faculty", "Faculty"],
  ["placements", "Placements"],
  ["infrastructure", "Infrastructure"],
  ["campusLife", "Campus life"],
  ["value", "Value for money"],
] as const;
type Aspect = (typeof ASPECTS)[number][0];

interface Review { id: string; authorName: string; relation: string; programme?: string; graduationYear?: number | null; overall: number; ratings: Partial<Record<Aspect, number>>; title: string; pros: string; cons: string; createdAt: string; isMine: boolean }
interface Online { summary: string | null; themes: { topic: string; sentiment: string; detail: string }[]; ratings: { site: string; rating: number; outOf: number; reviewCount: number | null; url: string | null }[]; sources: { url: string; title: string }[]; fetchedAt: string }
interface Data { summary: { count: number; overall: number | null; aspects: Record<Aspect, number | null>; distribution: { stars: number; count: number }[] }; mine: string | null; results: Review[]; online: Online | null; onlineAvailable: boolean }

const RELATION: Record<string, string> = { "current-student": "Current student", alumni: "Alumni", applicant: "Applicant", parent: "Parent" };

function Stars({ value, size = "h-4 w-4" }: { value: number; size?: string }) {
  return (
    <span className="inline-flex" aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((i) => <Star key={i} className={cx(size, i <= Math.round(value) ? "fill-warn text-warn" : "text-stone")} />)}
    </span>
  );
}

function StarInput({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  return (
    <div className="flex items-center gap-1" role="radiogroup" aria-label={label}>
      {[1, 2, 3, 4, 5].map((i) => (
        <button key={i} type="button" role="radio" aria-checked={value === i} aria-label={`${i} star${i > 1 ? "s" : ""}`} onClick={() => onChange(i)} className="rounded p-0.5 focus-visible:ring-2 focus-visible:ring-brand">
          <Star className={cx("h-5 w-5", i <= value ? "fill-warn text-warn" : "text-stone hover:text-warn")} />
        </button>
      ))}
    </div>
  );
}

export function CollegeReviews({ collegeId, collegeName, courses }: { collegeId: string; collegeName: string; courses: string[]; base?: string }) {
  const qc = useQueryClient();
  const { signedIn } = useAuth();
  const q = useQuery({ queryKey: ["reviews", collegeId], queryFn: () => get<Data>(`/colleges/${collegeId}/reviews`) });
  const [writing, setWriting] = useState(false);

  // Online summary: start research on first view, then poll until it lands.
  const startOnline = useMutation({ mutationFn: () => post<{ status: string }>(`/colleges/${collegeId}/reviews/online`, {}) });
  const onlinePoll = useQuery({
    queryKey: ["reviews-online", collegeId],
    queryFn: () => get<{ status: string; online: Online | null }>(`/colleges/${collegeId}/reviews/online`),
    enabled: startOnline.data?.status === "running",
    refetchInterval: (query) => (query.state.data?.status === "done" || query.state.dataUpdateCount > 30 ? false : 3000),
  });
  useEffect(() => {
    if (q.data && q.data.onlineAvailable && !q.data.online && startOnline.isIdle) startOnline.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q.data]);
  const online = onlinePoll.data?.online ?? q.data?.online ?? null;
  const onlineRunning = startOnline.data?.status === "running" && onlinePoll.data?.status !== "done";

  const s = q.data?.summary;
  return (
    <Panel>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PanelTitle sub="From students on CollegeCompass, plus a summary of what students say online.">Reviews</PanelTitle>
        {signedIn ? (
          <Button size="sm" variant={writing ? "ghost" : "outline"} onClick={() => setWriting((w) => !w)}>{writing ? "Cancel" : q.data?.mine ? "Edit your review" : "Write a review"}</Button>
        ) : (
          <Link to="/login" className="btn-outline btn-sm">Sign in to review</Link>
        )}
      </div>

      {writing && <ReviewForm collegeId={collegeId} collegeName={collegeName} courses={courses} existing={q.data?.results.find((r) => r.isMine)} onDone={() => { setWriting(false); qc.invalidateQueries({ queryKey: ["reviews", collegeId] }); }} />}

      {s && s.count > 0 && (
        <div className="mb-6 grid gap-6 rounded-xl bg-parchment p-4 sm:grid-cols-[auto_1fr]">
          <div className="text-center sm:pr-6">
            <p className="num text-4xl font-bold text-ink">{s.overall}</p>
            <Stars value={s.overall ?? 0} />
            <p className="mt-1 text-xs text-slate">{s.count} student review{s.count === 1 ? "" : "s"}</p>
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
            {ASPECTS.map(([k, label]) => (
              <div key={k}>
                <dt className="text-xs text-slate">{label}</dt>
                <dd className="font-semibold text-ink">{s.aspects[k] ?? "—"}{s.aspects[k] ? <span className="font-normal text-slate"> / 5</span> : null}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {q.data?.results.length ? (
        <ul className="mb-6 divide-y divide-stone">
          {q.data.results.map((r) => (
            <li key={r.id} className="py-4">
              <div className="flex flex-wrap items-center gap-2">
                <Stars value={r.overall} />
                <p className="font-semibold text-ink">{r.title}</p>
              </div>
              <p className="mt-0.5 text-xs text-slate">{r.authorName} · {RELATION[r.relation]}{r.programme ? ` · ${r.programme}` : ""}{r.graduationYear ? ` · ${r.graduationYear}` : ""} · {dateShort(r.createdAt)}</p>
              <div className="mt-2 grid gap-3 text-sm sm:grid-cols-2">
                <p><span className="font-semibold text-success">Liked: </span>{r.pros}</p>
                <p><span className="font-semibold text-danger">Could be better: </span>{r.cons}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        !writing && <p className="mb-6 text-sm text-slate">No student reviews on CollegeCompass yet. {signedIn ? "Studied or applied here? Your review helps the next student." : ""}</p>
      )}

      <div className="rounded-xl border border-stone p-4">
        <h4 className="flex items-center gap-2 text-sm font-semibold text-ink"><Globe2 className="h-4 w-4 text-brand" /> What students say online</h4>
        {onlineRunning || (startOnline.isPending && !online) ? (
          <p className="mt-2 flex items-center gap-2 text-sm text-slate"><span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-brand border-t-transparent" /> Reading public review pages for this college…</p>
        ) : online && (online.summary || online.ratings.length) ? (
          <div className="mt-3 space-y-4">
            {online.ratings.length > 0 && (
              <ul className="flex flex-wrap gap-2">
                {online.ratings.map((r) => (
                  <li key={r.site}>
                    {r.url ? (
                      <a href={r.url} target="_blank" rel="noreferrer" className="chip-neutral px-3 py-1 hover:text-ink"><Star className="h-3 w-3 fill-warn text-warn" /> {r.rating}/{r.outOf} on {r.site}{r.reviewCount ? ` (${r.reviewCount.toLocaleString("en-IN")})` : ""}</a>
                    ) : (
                      <span className="chip-neutral px-3 py-1"><Star className="h-3 w-3 fill-warn text-warn" /> {r.rating}/{r.outOf} on {r.site}</span>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {online.summary && <p className="text-sm leading-relaxed text-ink">{online.summary}</p>}
            {online.themes.length > 0 && (
              <ul className="grid gap-2 sm:grid-cols-2">
                {online.themes.map((t) => (
                  <li key={t.topic} className="rounded-lg bg-stone-50 px-3 py-2 text-sm">
                    <span className={cx("mr-2", t.sentiment === "positive" ? "chip-forest" : t.sentiment === "negative" ? "chip-rust" : "chip-gold")}>{t.topic}</span>
                    {t.detail}
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-slate">
              AI summary of public review pages, {dateShort(online.fetchedAt)}. Individual experiences vary.
              {online.sources.length > 0 && <> Sources: {online.sources.slice(0, 5).map((src, i) => <a key={src.url} href={src.url} target="_blank" rel="noreferrer" className="link">{i ? ", " : " "}{src.title}<ExternalLink className="ml-0.5 inline h-2.5 w-2.5" /></a>)}</>}
            </p>
          </div>
        ) : (
          <p className="mt-2 text-sm text-slate">{q.data?.onlineAvailable === false ? "Online review summaries are not available right now." : "We couldn't find enough public reviews for this college yet."}</p>
        )}
      </div>
      <ErrorNote error={q.error} className="mt-3" />
    </Panel>
  );
}

function ReviewForm({ collegeId, collegeName, courses, existing, onDone }: { collegeId: string; collegeName: string; courses: string[]; existing?: Review; onDone: () => void }) {
  const [f, setF] = useState({
    relation: existing?.relation ?? "current-student",
    programme: existing?.programme ?? courses[0] ?? "",
    graduationYear: existing?.graduationYear ? String(existing.graduationYear) : "",
    overall: existing?.overall ?? 0,
    ratings: (existing?.ratings ?? {}) as Partial<Record<Aspect, number>>,
    title: existing?.title ?? "",
    pros: existing?.pros ?? "",
    cons: existing?.cons ?? "",
    showName: existing ? existing.authorName !== "Anonymous student" : true,
  });
  const save = useMutation({
    mutationFn: () => post(`/colleges/${collegeId}/reviews`, { ...f, graduationYear: f.graduationYear ? Number(f.graduationYear) : null, programme: f.programme || undefined }),
    onSuccess: onDone,
  });
  const remove = useMutation({ mutationFn: () => del(`/colleges/${collegeId}/reviews/mine`), onSuccess: onDone });
  const ready = f.overall > 0 && f.title.trim().length >= 4 && f.pros.trim().length >= 10 && f.cons.trim().length >= 10;
  return (
    <form className="mb-6 space-y-4 rounded-xl border border-lavender bg-white p-4" onSubmit={(e) => { e.preventDefault(); if (ready) save.mutate(); }}>
      <p className="text-sm text-slate">Your honest experience of {collegeName}. Reviews show your first name (or "Anonymous student") and never your email.</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="You are"><Select value={f.relation} onChange={(e) => setF({ ...f, relation: e.target.value })}>{Object.entries(RELATION).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></Field>
        <Field label="Programme">{courses.length ? <Select value={f.programme} onChange={(e) => setF({ ...f, programme: e.target.value })}>{courses.map((c) => <option key={c}>{c}</option>)}<option value="">Other</option></Select> : <Input value={f.programme} onChange={(e) => setF({ ...f, programme: e.target.value })} />}</Field>
        <Field label="Graduation year (optional)"><Input inputMode="numeric" value={f.graduationYear} onChange={(e) => setF({ ...f, graduationYear: e.target.value.replace(/\D/g, "").slice(0, 4) })} placeholder="2027" /></Field>
      </div>
      <Field label="Overall rating"><StarInput value={f.overall} onChange={(v) => setF({ ...f, overall: v })} label="Overall rating" /></Field>
      <div className="grid gap-3 sm:grid-cols-3">
        {ASPECTS.map(([k, label]) => (
          <div key={k}>
            <p className="label">{label}</p>
            <StarInput value={f.ratings[k] ?? 0} onChange={(v) => setF({ ...f, ratings: { ...f.ratings, [k]: v } })} label={label} />
          </div>
        ))}
      </div>
      <Field label="Headline"><Input value={f.title} maxLength={100} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="e.g. Good coding culture, average placements" /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="What you liked"><Textarea rows={4} maxLength={1500} value={f.pros} onChange={(e) => setF({ ...f, pros: e.target.value })} /></Field>
        <Field label="What could be better"><Textarea rows={4} maxLength={1500} value={f.cons} onChange={(e) => setF({ ...f, cons: e.target.value })} /></Field>
      </div>
      <label className="inline-flex items-center gap-2 text-sm text-slate"><input type="checkbox" className="accent-[#6555E2]" checked={f.showName} onChange={(e) => setF({ ...f, showName: e.target.checked })} /> Show my first name</label>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={!ready} loading={save.isPending}>{existing ? "Update review" : "Post review"}</Button>
        {existing && <Button type="button" variant="ghost" loading={remove.isPending} onClick={() => window.confirm("Delete your review?") && remove.mutate()}>Delete review</Button>}
      </div>
      {!ready && <p className="text-xs text-slate">Add an overall rating, a headline and at least a sentence each for what you liked and what could be better.</p>}
      <ErrorNote error={save.error ?? remove.error} />
    </form>
  );
}
