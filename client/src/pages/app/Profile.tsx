import { Button, emptyDraft, SaveError, useDraft, useProfileSections, useSaveProfile } from "@/components/ProfileForm";
import { useAuth } from "@/lib/auth";
import { PageHeader, Panel, PanelTitle } from "@/components/ui";
import { useState } from "react";

export default function Profile() {
  const { me, logout, mode } = useAuth();
  const [draft, setDraft] = useDraft({ ...emptyDraft(), ...(me?.profile ?? {}) });
  const s = useProfileSections(draft, setDraft);
  const [saved, setSaved] = useState(false);
  const save = useSaveProfile(() => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2500);
  });
  const sections = [
    ["Stage and basics", s.about],
    ["Academic profile", s.academic],
    ["Goals and interests", s.goals],
    ["Budget and time", s.money],
    ...(draft.status !== "pre-admission" ? [["Skills", s.skills] as const] : []),
  ] as const;
  return (
    <div>
      <PageHeader
        title="Profile and settings"
        lead="Everything here shapes your recommendations. Changing your stage or year changes your dashboard."
        actions={<Button onClick={() => save.mutate(draft)} loading={save.isPending}>{saved ? "Saved" : "Save changes"}</Button>}
      />
      <SaveError error={save.error} />
      <div className="space-y-6">
        {sections.map(([title, body]) => (
          <Panel key={title}>
            <PanelTitle>{title}</PanelTitle>
            {body}
          </Panel>
        ))}
        <Panel>
          <PanelTitle>Account</PanelTitle>
          <p className="text-sm text-slate">Signed in as {me?.user.email ?? "demo user"}{mode === "demo" ? " (demo sign-in)" : ""}. Role: {me?.user.role}.</p>
          <p className="mt-2 text-sm text-slate">Your academic records and preferences are stored privately and used only to personalise CollegeCompass. They are never shared with colleges, employers or scraping sources.</p>
          <Button variant="outline" className="mt-4" onClick={() => logout()}>Sign out</Button>
        </Panel>
      </div>
      <div className="mt-6 flex justify-end">
        <Button onClick={() => save.mutate(draft)} loading={save.isPending}>{saved ? "Saved" : "Save changes"}</Button>
      </div>
    </div>
  );
}
