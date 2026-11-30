import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Logo } from "@/components/brand";
import { Button, emptyDraft, SaveError, useDraft, useProfileSections, useSaveProfile } from "@/components/ProfileForm";
import { useAuth, demoName } from "@/lib/auth";
import { cx } from "@/lib/format";

export default function Onboarding() {
  const { me } = useAuth();
  const nav = useNavigate();
  const [draft, setDraft] = useDraft(me?.profile ? { ...emptyDraft(), ...me.profile } : emptyDraft(demoName() ?? ""));
  const sections = useProfileSections(draft, setDraft);
  const save = useSaveProfile(() => nav("/app"));
  const steps = [
    { key: "about", title: "About you", lead: "This decides which parts of CollegeCompass you see first.", body: sections.about },
    { key: "academic", title: draft.status === "pre-admission" ? "Your marks and course" : "Your degree", lead: "Used for eligibility checks and to place you on your journey.", body: sections.academic },
    { key: "goals", title: "Goals and interests", lead: "Recommendations follow what you want, not what's popular.", body: sections.goals },
    { key: "money", title: "Budget and time", lead: "Plans that ignore your budget or your week aren't plans.", body: sections.money },
    ...(draft.status !== "pre-admission" ? [{ key: "skills", title: "What you already know", lead: "Your plan skips what you know and starts from the next step.", body: sections.skills }] : []),
  ];
  const [i, setI] = useState(0);
  const step = steps[Math.min(i, steps.length - 1)];
  const last = i >= steps.length - 1;
  const canNext = step.key !== "about" || draft.name.trim().length > 0;

  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-stone bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-5">
          <Logo to="/" />
          <p className="num text-sm text-slate">Step {i + 1} of {steps.length}</p>
        </div>
        <div className="mx-auto flex max-w-3xl gap-1.5 px-5 pb-3">
          {steps.map((s, idx) => <span key={s.key} className={cx("h-1 flex-1 rounded-full transition-colors", idx <= i ? "bg-brand" : "bg-stone")} />)}
        </div>
      </header>
      <main className="mx-auto max-w-3xl px-5 py-10">
        <h1 className="text-[2rem] font-bold">{step.title}</h1>
        <p className="mt-1 text-slate">{step.lead}</p>
        <div className="panel panel-pad mt-8">{step.body}</div>
        <SaveError error={save.error} />
        <div className="mt-6 flex items-center justify-between">
          <Button variant="ghost" onClick={() => setI((x) => Math.max(0, x - 1))} disabled={i === 0}>Back</Button>
          {last ? (
            <Button onClick={() => save.mutate(draft)} loading={save.isPending}>Finish and open my dashboard</Button>
          ) : (
            <Button onClick={() => setI((x) => x + 1)} disabled={!canNext}>Continue</Button>
          )}
        </div>
        <p className="mt-8 text-xs text-slate">We store only what's needed to personalise guidance. Your profile is never shared with colleges or third parties, and you can edit it any time.</p>
      </main>
    </div>
  );
}
