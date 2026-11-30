import { useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BookOpen, Briefcase, GraduationCap } from "lucide-react";
import { put } from "@/lib/api";
import { useSkills } from "@/lib/hooks";
import { cx } from "@/lib/format";
import type { Profile } from "@/lib/types";
import { Button, ErrorNote, Field, Input, Select, TagInput, Toggle } from "@/components/ui";

const TRACKS = [
  ["fullstack", "Full-stack web development"],
  ["mobile", "Mobile app development"],
  ["data", "Data analytics"],
  ["cloud", "Cloud & DevOps"],
  ["security", "Cybersecurity"],
  ["ai-ml", "AI / Machine learning"],
];

const CATEGORY_LABEL: Record<string, string> = {
  foundation: "Foundations", "core-cs": "Core computer science", web: "Web", mobile: "Mobile", data: "Data", cloud: "Cloud", security: "Security", career: "Career readiness", soft: "Communication",
};

export type Draft = Omit<Profile, "uid" | "onboardingComplete">;

export const emptyDraft = (name = ""): Draft => ({
  name,
  location: { city: "", state: "" },
  preferredLanguage: "English",
  status: "in-college",
  academic: { degree: "BCA", degreeDurationYears: 3, currentYear: 1, currentSemester: 1, class10Percent: null, class12Percent: null, cgpa: null, targetCourse: "BCA" },
  preferences: { interests: [], learningStyle: "Video + practice" },
  financial: { monthlyLearningBudget: 0, preferFree: true, willingToPayForCertificates: false, totalEducationBudget: null, needsScholarship: false, needsHostel: false },
  career: { targetRoles: [], targetTrack: "fullstack", preferredLocations: [], workMode: "any", higherEducationInterest: false, entrepreneurialInterest: false },
  availability: { hoursPerWeek: 10 },
  skills: [],
});

const num = (v: string) => (v === "" ? null : Number(v));

export function useSaveProfile(onDone?: () => void) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (d: Draft) => put<{ profile: Profile }>("/me/profile", cleanDraft(d)),
    onSuccess: async () => {
      await qc.invalidateQueries();
      onDone?.();
    },
  });
}

function cleanDraft(d: Draft) {
  const a = { ...d.academic };
  if (d.status === "pre-admission") {
    a.currentYear = null;
    a.currentSemester = null;
  }
  return { ...d, academic: a, skills: d.skills.map(({ id, status }) => ({ id, status })) };
}

/** Sections shared by onboarding (one per step) and the profile page (all at once). */
export function useProfileSections(draft: Draft, setDraft: (d: Draft) => void) {
  const set = <K extends keyof Draft>(k: K, v: Partial<Draft[K]>) => setDraft({ ...draft, [k]: typeof v === "object" && !Array.isArray(v) ? { ...(draft[k] as object), ...v } : v });
  const pre = draft.status === "pre-admission";
  const grad = draft.status === "graduate";

  const about: ReactNode = (
    <div className="space-y-6">
      <div>
        <p className="label">Where are you right now?</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {([
            ["pre-admission", "Choosing a college", "Class 12 or applying now", GraduationCap],
            ["in-college", "Studying", "Currently in a degree", BookOpen],
            ["graduate", "Graduated", "Finished my degree", Briefcase],
          ] as const).map(([v, t, s, Icon]) => (
            <button
              key={v}
              type="button"
              onClick={() => setDraft({ ...draft, status: v })}
              aria-pressed={draft.status === v}
              className={cx("flex flex-col items-start gap-1 rounded-md border p-4 text-left transition-colors", draft.status === v ? "border-brand bg-brand text-white" : "border-stone bg-white hover:border-slate-300")}
            >
              <Icon className={cx("mb-1 h-5 w-5", draft.status === v ? "text-brand" : "text-slate")} />
              <span className="font-semibold">{t}</span>
              <span className={cx("text-xs", draft.status === v ? "text-white/75" : "text-slate")}>{s}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your name"><Input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} autoComplete="name" /></Field>
        <Field label="Preferred language"><Select value={draft.preferredLanguage} onChange={(e) => setDraft({ ...draft, preferredLanguage: e.target.value })}><option>English</option><option>Hindi</option><option>English and Hindi</option></Select></Field>
        <Field label="City"><Input value={draft.location?.city ?? ""} onChange={(e) => set("location", { city: e.target.value })} placeholder="Jaipur" /></Field>
        <Field label="State"><Input value={draft.location?.state ?? ""} onChange={(e) => set("location", { state: e.target.value })} placeholder="Rajasthan" /></Field>
      </div>
    </div>
  );

  const academic: ReactNode = (
    <div className="grid gap-4 sm:grid-cols-2">
      {pre ? (
        <>
          <Field label="Current qualification"><Select value={draft.academic.currentQualification ?? "Class 12"} onChange={(e) => set("academic", { currentQualification: e.target.value })}><option>Class 12 (appearing)</option><option>Class 12</option><option>Diploma</option></Select></Field>
          <Field label="Course you want"><Select value={draft.academic.targetCourse ?? "BCA"} onChange={(e) => set("academic", { targetCourse: e.target.value })}><option>BCA</option></Select></Field>
          <Field label="Class 10 percentage"><Input type="number" min={0} max={100} value={draft.academic.class10Percent ?? ""} onChange={(e) => set("academic", { class10Percent: num(e.target.value) })} /></Field>
          <Field label="Class 12 percentage" hint="Expected marks are fine if results aren't out yet."><Input type="number" min={0} max={100} value={draft.academic.class12Percent ?? ""} onChange={(e) => set("academic", { class12Percent: num(e.target.value) })} /></Field>
        </>
      ) : (
        <>
          <Field label="Degree"><Select value={draft.academic.degree ?? "BCA"} onChange={(e) => set("academic", { degree: e.target.value })}>{["BCA", "BSc CS", "BTech", "BCom", "BBA", "MCA", "MBA", "MTech", "MSc", "Other"].map((d) => <option key={d}>{d}</option>)}</Select></Field>
          <Field label="Degree length (years)"><Select value={draft.academic.degreeDurationYears ?? 3} onChange={(e) => set("academic", { degreeDurationYears: Number(e.target.value) })}>{[2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}</Select></Field>
          <Field label="College"><Input value={draft.academic.college ?? ""} onChange={(e) => set("academic", { college: e.target.value })} /></Field>
          <Field label="University"><Input value={draft.academic.university ?? ""} onChange={(e) => set("academic", { university: e.target.value })} /></Field>
          <Field label="Specialisation" hint="Optional"><Input value={draft.academic.specialization ?? ""} onChange={(e) => set("academic", { specialization: e.target.value })} /></Field>
          {!grad && (
            <div className="grid grid-cols-2 gap-4">
              <Field label="Current year"><Select value={draft.academic.currentYear ?? 1} onChange={(e) => { const y = Number(e.target.value); set("academic", { currentYear: y, currentSemester: y * 2 - 1 }); }}>{Array.from({ length: draft.academic.degreeDurationYears ?? 3 }, (_, i) => <option key={i} value={i + 1}>Year {i + 1}</option>)}</Select></Field>
              <Field label="Semester"><Select value={draft.academic.currentSemester ?? 1} onChange={(e) => set("academic", { currentSemester: Number(e.target.value) })}>{Array.from({ length: (draft.academic.degreeDurationYears ?? 3) * 2 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}</Select></Field>
            </div>
          )}
          <Field label="CGPA (out of 10)" hint="Optional"><Input type="number" step="0.01" min={0} max={10} value={draft.academic.cgpa ?? ""} onChange={(e) => set("academic", { cgpa: num(e.target.value) })} /></Field>
          <Field label="Class 12 percentage" hint="Optional"><Input type="number" min={0} max={100} value={draft.academic.class12Percent ?? ""} onChange={(e) => set("academic", { class12Percent: num(e.target.value) })} /></Field>
        </>
      )}
    </div>
  );

  const goals: ReactNode = (
    <div className="space-y-5">
      <Field label="Career direction" hint="Drives your skill plan. You can change it later.">
        <Select value={draft.career.targetTrack} onChange={(e) => set("career", { targetTrack: e.target.value })}>{TRACKS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
      </Field>
      <Field label="Target roles"><TagInput value={draft.career.targetRoles ?? []} onChange={(v) => set("career", { targetRoles: v })} placeholder="Type a role and press Enter" suggestions={["Full-stack developer", "Frontend developer", "Flutter developer", "Data analyst", "Cloud engineer", "Software engineer"]} /></Field>
      <Field label="Interests"><TagInput value={draft.preferences.interests ?? []} onChange={(v) => set("preferences", { interests: v })} placeholder="e.g. web apps, design, finance" suggestions={["Web apps", "Mobile apps", "AI", "Design", "Startups", "Gaming", "Finance"]} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="How you learn best"><Select value={draft.preferences.learningStyle} onChange={(e) => set("preferences", { learningStyle: e.target.value })}>{["Video + practice", "Reading docs", "Building projects", "Structured courses"].map((x) => <option key={x}>{x}</option>)}</Select></Field>
        <Field label="Work preference"><Select value={draft.career.workMode} onChange={(e) => set("career", { workMode: e.target.value as Draft["career"]["workMode"] })}><option value="any">No preference</option><option value="remote">Remote</option><option value="hybrid">Hybrid</option><option value="office">Office</option></Select></Field>
      </div>
      <Field label="Preferred job locations"><TagInput value={draft.career.preferredLocations ?? []} onChange={(v) => set("career", { preferredLocations: v })} placeholder="e.g. Jaipur, Bengaluru" suggestions={["Jaipur", "Bengaluru", "Pune", "Delhi NCR", "Hyderabad"]} /></Field>
      <div className="flex flex-wrap gap-6">
        <Toggle checked={!!draft.career.higherEducationInterest} onChange={(v) => set("career", { higherEducationInterest: v })} label="Considering MCA, MSc or MBA" />
        <Toggle checked={!!draft.career.entrepreneurialInterest} onChange={(v) => set("career", { entrepreneurialInterest: v })} label="Interested in starting something" />
      </div>
    </div>
  );

  const money: ReactNode = (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        {pre && <Field label="Total budget for the degree (₹)" hint="Tuition, plus hostel if you need it"><Input type="number" min={0} step={10000} value={draft.financial.totalEducationBudget ?? ""} onChange={(e) => set("financial", { totalEducationBudget: num(e.target.value) })} placeholder="300000" /></Field>}
        <Field label="Monthly learning budget (₹)" hint="For courses and certificates. ₹0 shows free options only."><Input type="number" min={0} step={100} value={draft.financial.monthlyLearningBudget ?? 0} onChange={(e) => set("financial", { monthlyLearningBudget: num(e.target.value) })} /></Field>
        <Field label="Study time per week (hours)" hint="Used to size your plan. 2 hours a day is 14."><Input type="number" min={1} max={80} value={draft.availability.hoursPerWeek} onChange={(e) => setDraft({ ...draft, availability: { hoursPerWeek: Number(e.target.value) || 1 } })} /></Field>
      </div>
      <div className="flex flex-wrap gap-6">
        <Toggle checked={!!draft.financial.preferFree} onChange={(v) => set("financial", { preferFree: v })} label="Prefer free courses" />
        <Toggle checked={!!draft.financial.willingToPayForCertificates} onChange={(v) => set("financial", { willingToPayForCertificates: v })} label="Willing to pay for certificates" />
        <Toggle checked={!!draft.financial.needsScholarship} onChange={(v) => set("financial", { needsScholarship: v })} label="I need a scholarship" />
        {pre && <Toggle checked={!!draft.financial.needsHostel} onChange={(v) => set("financial", { needsHostel: v })} label="I need a hostel" />}
      </div>
    </div>
  );

  return { about, academic, goals, money, skills: <SkillPicker draft={draft} setDraft={setDraft} /> };
}

function SkillPicker({ draft, setDraft }: { draft: Draft; setDraft: (d: Draft) => void }) {
  const { skills } = useSkills();
  const status = (id: string) => draft.skills.find((s) => s.id === id)?.status;
  const cycle = (id: string) => {
    const cur = status(id);
    const next = cur === undefined ? "completed" : cur === "completed" ? "learning" : undefined;
    const rest = draft.skills.filter((s) => s.id !== id);
    setDraft({ ...draft, skills: next ? [...rest, { id, status: next }] : rest });
  };
  const cats = [...new Set(skills.map((s) => s.category))];
  return (
    <div className="space-y-5">
      <p className="text-sm text-slate">Click once for <span className="font-semibold text-success">know it</span>, twice for <span className="font-semibold text-warn">learning now</span>, three times to clear. Be honest: your plan starts from here.</p>
      {cats.map((cat) => (
        <div key={cat}>
          <p className="mb-2 text-xs font-semibold text-slate">{CATEGORY_LABEL[cat] ?? cat}</p>
          <div className="flex flex-wrap gap-2">
            {skills.filter((s) => s.category === cat).map((s) => {
              const st = status(s.id);
              return (
                <button key={s.id} type="button" onClick={() => cycle(s.id)} aria-pressed={!!st} title={s.description}
                  className={cx("rounded border px-3 py-1.5 text-[13px] transition-colors", st === "completed" ? "border-success bg-success text-white" : st === "learning" ? "border-brand bg-warn-50 text-warn" : "border-stone bg-white text-ink hover:border-slate-300")}>
                  {s.name}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

export function SaveError({ error }: { error: unknown }) {
  return <ErrorNote error={error} className="mt-4" />;
}

export { Button };
export function useDraft(initial: Draft) {
  return useState<Draft>(initial);
}
