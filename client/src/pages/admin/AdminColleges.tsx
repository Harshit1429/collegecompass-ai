import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, patch, post } from "@/lib/api";
import { dateShort, inr } from "@/lib/format";
import type { CollegeSummary } from "@/lib/types";
import { Button, ComingSoon, ErrorNote, Field, Input, LoadingRows, PageHeader, Panel, PanelTitle, Select } from "@/components/ui";
import { AdminOnly } from "./shared";

export default function AdminColleges() {
  return <AdminOnly><Inner /></AdminOnly>;
}

function Inner() {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["colleges", "all"], queryFn: () => get<{ results: CollegeSummary[] }>("/colleges") });
  const [form, setForm] = useState({ name: "", city: "Jaipur", state: "Rajasthan", ownership: "private", institutionType: "affiliated-college", website: "" });
  const add = useMutation({ mutationFn: () => post("/admin/colleges", form), onSuccess: () => { setForm({ ...form, name: "", website: "" }); qc.invalidateQueries({ queryKey: ["colleges"] }); } });
  const setSite = useMutation({ mutationFn: (v: { id: string; website: string }) => patch(`/admin/colleges/${v.id}`, { website: v.website }), onSuccess: () => qc.invalidateQueries({ queryKey: ["colleges"] }) });

  return (
    <div>
      <PageHeader title="College management" lead="Add colleges, set official websites, then use Scraping to collect their data." />
      <Panel>
        <PanelTitle>Add a college</PanelTitle>
        <form className="grid gap-4 md:grid-cols-3" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
          <Field label="Name"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="City"><Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></Field>
          <Field label="State"><Input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} /></Field>
          <Field label="Ownership"><Select value={form.ownership} onChange={(e) => setForm({ ...form, ownership: e.target.value })}><option value="private">Private</option><option value="government">Government</option></Select></Field>
          <Field label="Type"><Select value={form.institutionType} onChange={(e) => setForm({ ...form, institutionType: e.target.value })}><option value="university">University</option><option value="affiliated-college">Affiliated college</option><option value="deemed-university">Deemed university</option></Select></Field>
          <Field label="Official website"><Input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} placeholder="https://" /></Field>
          <div className="md:col-span-3"><Button type="submit" disabled={form.name.length < 3} loading={add.isPending}>Add college</Button></div>
        </form>
        <ErrorNote error={add.error} className="mt-3" />
      </Panel>
      <Panel className="mt-6" pad={false}>
        {list.isLoading ? <div className="p-6"><LoadingRows /></div> : (
          <table className="table-base">
            <thead><tr><th>College</th><th>Official website</th><th className="text-right">Fee</th><th>Status</th></tr></thead>
            <tbody>
              {list.data?.results.map((c) => (
                <tr key={c.id}>
                  <td><Link to={`/app/colleges/${c.slug}`} className="font-semibold text-navy hover:text-teal">{c.name}</Link><p className="text-xs text-slate">Updated {dateShort(c.updatedAt)}</p></td>
                  <td><Input className="h-8 text-xs" defaultValue={c.website ?? ""} placeholder="Not set" onBlur={(e) => e.target.value !== (c.website ?? "") && setSite.mutate({ id: c.id, website: e.target.value })} aria-label={`Website for ${c.name}`} /></td>
                  <td className="num text-right">{inr(c.programmeFee)}</td>
                  <td><span className={c.dataStatus === "verified" ? "chip-forest" : c.dataStatus === "scraped" ? "chip-gold" : "chip-neutral"}>{c.dataStatus === "seeded-research" ? "Researched" : c.dataStatus}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
      <ErrorNote error={setSite.error} className="mt-3" />
      <div className="mt-6 grid gap-6 md:grid-cols-2">
        <ComingSoon title="Course and resource management" body="Courses are seeded from the server's catalogue file today. An editor for courses, learning resources and career paths is next on the admin roadmap." />
        <ComingSoon title="User reports" body="Students will be able to flag a wrong figure from any college page; reports will land here for review." />
      </div>
    </div>
  );
}
