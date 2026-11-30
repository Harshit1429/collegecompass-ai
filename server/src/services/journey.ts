import { TRACKS } from "../seed/skills";
import type { JourneyStage, LearningResource, Skill, StudentProfile } from "../types/domain";

/**
 * Deterministic student-journey engine. It works without AI so the core experience is reliable;
 * the AI layer (StudentJourneyService) adds narrative and personalised advice on top of this output.
 */

export function stageFor(p: Pick<StudentProfile, "status" | "academic">): JourneyStage {
  if (p.status === "pre-admission") return "discover";
  if (p.status === "graduate") return "graduate";
  const year = p.academic.currentYear ?? 1;
  const duration = p.academic.degreeDurationYears ?? 3;
  return year >= duration ? "prepare" : "develop";
}

export const STAGE_COPY: Record<JourneyStage, { title: string; focus: string }> = {
  discover: { title: "Discover", focus: "Find a college and course that fit your marks, budget and goals." },
  enroll: { title: "Enroll", focus: "Complete applications, documents and fee milestones on time." },
  develop: { title: "Develop", focus: "Build strong foundations and a specialisation, one semester at a time." },
  prepare: { title: "Prepare", focus: "Interview practice, projects, resume and applications." },
  graduate: { title: "Graduate", focus: "First job, higher education or certifications." },
  evolve: { title: "Evolve", focus: "Keep skills current and plan your next move." },
};

export function yearFocus(year: number, duration: number): string[] {
  if (year <= 1) return ["Programming fundamentals", "Problem solving", "Web basics (HTML, CSS, JavaScript)", "Git & GitHub", "Communication"];
  if (year === 2) return ["Data structures & algorithms", "OOP, DBMS, OS, Networks", "Specialisation stack", "First real projects", "Internship preparation"];
  if (year >= duration) return ["Interview preparation (DSA, aptitude, HR)", "Capstone and portfolio", "Applications and placements", "Higher-education decisions"];
  return ["Advanced DSA", "Full projects and system design basics", "Resume and portfolio", "Internship applications", "Company-specific preparation"];
}

/** The student's track: their choice if it's a known track, else detected from roles and interests, else full-stack. */
export function resolveTrack(profile: StudentProfile): string {
  const chosen = (profile.career?.targetTrack ?? "").trim().toLowerCase();
  if (chosen && TRACKS[chosen]) return chosen;
  const text = [chosen, ...(profile.career?.targetRoles ?? []), ...(profile.preferences?.interests ?? []), profile.academic?.specialization ?? ""].join(" ");
  return detectTrack(text) ?? "fullstack";
}

export function detectTrack(text: string): string | null {
  const t = text.toLowerCase();
  let best: { id: string; hits: number } | null = null;
  for (const [id, { keywords }] of Object.entries(TRACKS)) {
    const hits = keywords.filter((k) => t.includes(k)).length;
    if (hits && (!best || hits > best.hits)) best = { id, hits };
  }
  return best?.id ?? null;
}

/**
 * Priority for a student in `year`: skills recommended for the current year come first,
 * track-specific skills before generic ones, earlier-year gaps stay visible but slightly later.
 */
export function skillPriority(s: Skill, year: number): number {
  const yearGap = s.recommendedYear >= year ? s.recommendedYear - year : (year - s.recommendedYear) * 0.75;
  return yearGap + (s.tracks.length >= 5 ? 0.6 : 0) + (s.category === "soft" ? 0.3 : 0);
}

/** Topological order over the track's skills, ordered by priority for the student's year. */
export function orderedTrackSkills(skills: Skill[], track: string | null, year = 1, completed: Set<string> = new Set()): Skill[] {
  const inTrack = skills.filter((s) => !track || s.tracks.includes(track));
  const byId = new Map(skills.map((s) => [s.id, s]));
  // Pull in prerequisites from outside the track so the path is complete.
  const needed = new Map(inTrack.map((s) => [s.id, s]));
  const queue = [...inTrack];
  while (queue.length) {
    const s = queue.pop()!;
    for (const p of s.prerequisites) {
      const ps = byId.get(p);
      if (ps && !needed.has(p)) {
        needed.set(p, ps);
        queue.push(ps);
      }
    }
  }
  // Already-completed skills go first so they never block what depends on them.
  const result: Skill[] = [...needed.values()].filter((s) => completed.has(s.id));
  const done = new Set<string>(result.map((s) => s.id));
  const pending = [...needed.values()].filter((s) => !completed.has(s.id)).sort((a, b) => skillPriority(a, year) - skillPriority(b, year));
  while (pending.length) {
    const idx = pending.findIndex((s) => s.prerequisites.every((p) => done.has(p) || !needed.has(p)));
    const [next] = pending.splice(idx === -1 ? 0 : idx, 1);
    result.push(next);
    done.add(next.id);
  }
  return result;
}

export interface PlannedSkill {
  id: string;
  name: string;
  estimatedHours: number;
  status: "completed" | "learning" | "ready" | "locked";
  missingPrerequisites: string[];
  courses: { free: LearningResource[]; paid: LearningResource[] };
}

export function buildJourney(profile: StudentProfile, skills: Skill[], courses: LearningResource[]) {
  const track = resolveTrack(profile);
  const completed = new Set(profile.skills.filter((s) => s.status === "completed").map((s) => s.id));
  const learning = new Set(profile.skills.filter((s) => s.status === "learning").map((s) => s.id));
  const year = profile.academic.currentYear ?? 1;
  const ordered = orderedTrackSkills(skills, track, year, completed);
  const names = new Map(skills.map((s) => [s.id, s.name]));
  const budget = profile.financial.monthlyLearningBudget ?? 0;

  const planned: PlannedSkill[] = ordered.map((s) => {
    const missing = s.prerequisites.filter((p) => !completed.has(p));
    const status: PlannedSkill["status"] = completed.has(s.id)
      ? "completed"
      : learning.has(s.id)
        ? "learning"
        : missing.length === 0
          ? "ready"
          : "locked";
    return {
      id: s.id,
      name: s.name,
      estimatedHours: s.estimatedHours,
      status,
      missingPrerequisites: missing.map((m) => names.get(m) ?? m),
      courses: coursesForSkill(s.id, courses, budget),
    };
  });

  const remaining = planned.filter((p) => p.status !== "completed");
  const hoursPerWeek = Math.max(1, profile.availability.hoursPerWeek || 6);

  // Pack remaining skills into ~16-week semesters at the student's weekly pace.
  const WEEKS_PER_SEMESTER = 16;
  const capacity = hoursPerWeek * WEEKS_PER_SEMESTER;
  const startSemester = profile.academic.currentSemester ?? ((profile.academic.currentYear ?? 1) - 1) * 2 + 1;
  const phases: { label: string; semester: number; skills: { id: string; name: string; hours: number }[]; hours: number }[] = [];
  let current = { semester: startSemester, hours: 0, skills: [] as { id: string; name: string; hours: number }[] };
  for (const skill of remaining) {
    if (current.hours + skill.estimatedHours > capacity && current.skills.length) {
      phases.push({ label: `Semester ${current.semester}`, ...current });
      current = { semester: current.semester + 1, hours: 0, skills: [] };
    }
    current.skills.push({ id: skill.id, name: skill.name, hours: skill.estimatedHours });
    current.hours += skill.estimatedHours;
  }
  if (current.skills.length) phases.push({ label: `Semester ${current.semester}`, ...current });

  const lastSemester = (profile.academic.degreeDurationYears ?? 3) * 2;
  const phasesOut = phases.map((ph) => ({ ...ph, beyondDegree: ph.semester > lastSemester }));
  const totalHours = remaining.reduce((s, x) => s + x.estimatedHours, 0);
  const trackSkillIds = new Set(skills.filter((s) => s.tracks.includes(track)).map((s) => s.id));
  const trackCompleted = [...trackSkillIds].filter((id) => completed.has(id)).length;

  return {
    stage: stageFor(profile),
    track,
    trackLabel: TRACKS[track]?.label ?? track,
    yearFocus: yearFocus(profile.academic.currentYear ?? 1, profile.academic.degreeDurationYears ?? 3),
    nextSkills: planned
      .filter((p) => p.status === "ready" || p.status === "learning")
      .sort((a, b) => (a.status === "learning" ? -1 : 0) - (b.status === "learning" ? -1 : 0))
      .slice(0, 5),
    skills: planned,
    phases: phasesOut,
    progress: {
      trackSkillsCompleted: trackCompleted,
      trackSkillsTotal: trackSkillIds.size,
      explanation: `${trackCompleted} of ${trackSkillIds.size} ${TRACKS[track]?.label ?? track} skills marked completed by you. Self-reported; not an employability score.`,
    },
    timeline: {
      hoursPerWeek,
      totalHours,
      weeks: Math.ceil(totalHours / hoursPerWeek),
      explanation: `About ${totalHours} guided-practice hours remain. At ${hoursPerWeek} h/week that is roughly ${Math.ceil(totalHours / hoursPerWeek)} weeks. Hour estimates are approximate.`,
    },
  };
}

export function coursesForSkill(skillId: string, courses: LearningResource[], _monthlyBudget: number) {
  const matching = courses.filter((c) => c.skills.includes(skillId));
  const free = matching.filter((c) => c.pricing === "free" || c.pricing === "free-audit");
  const paid = matching.filter((c) => c.pricing === "paid" || c.pricing === "subscription");
  return { free: free.slice(0, 3), paid: paid.slice(0, 2) };
}
