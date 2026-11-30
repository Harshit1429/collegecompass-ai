import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Upload } from "lucide-react";
import { get, patch, post } from "@/lib/api";
import { dateShort, inr } from "@/lib/format";
import type { CollegeSummary } from "@/lib/types";
import { Button, ErrorNote, Field, Input, LoadingRows, PageHeader, Panel, PanelTitle, Select, Tabs, Textarea } from "@/components/ui";
import { AdminOnly } from "./shared";

type Row = CollegeSummary & { visibility: "public" | "hidden"; scrapedAt: string | null; courses: string[]; discovered: boolean };

export default function AdminColleges() {
  return <AdminOnly><Inner /></AdminOnly>;
}

function Inner() {
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [visibility, setVisibility] = useState<"all" | "public" | "hidden">("all");
  const [page, setPage] = useState(1);
  const list = useQuery({
    queryKey: ["admin-colleges", q, visibility, page],
    queryFn: () => get<{ total: number; results: Row[] }>("/admin/colleges", { q: q || undefined, visibility, page, pageSize: 50 }),
    placeholderData: (p) => p,
  });
  const [form, setForm] = useState({ name: "", city: "", state: "", ownership: "private", institutionType: "affiliated-college", website: "" });
  const add = useMutation({ mutationFn: () => post("/admin/colleges", form), onSuccess: () => { setForm({ ...form, name: "", website: "" }); qc.invalidateQueries({ queryKey: ["admin-colleges"] }); } });
  const update = useMutation({ mutationFn: (v: { id: string; body: Record<string, string> }) => patch(`/admin/colleges/${v.id}`, v.body), onSuccess: () => { qc.invalidateQueries({ queryKey: ["admin-colleges"] }); qc.invalidateQueries({ queryKey: ["facets"] }); } });
  const pages = list.data ? Math.max(1, Math.ceil(list.data.total / 50)) : 1;

  return (
    <div>
      <PageHeader title="College management" lead="Every college in the database, including hidden ones that discovery found but that don't have sourced facts yet." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel>
          <PanelTitle>Add one college</PanelTitle>
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); add.mutate(); }}>
            <Field label="Name"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Official website"><Input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} placeholder="https://" /></Field>
            <Field label="City"><Input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></Field>
            <Field label="State"><Input value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} /></Field>
            <Field label="Ownership"><Select value={form.ownership} onChange={(e) => setForm({ ...form, ownership: e.target.value })}><option value="private">Private</option><option value="government">Government</option></Select></Field>
            <Field label="Type"><Select value={form.institutionType} onChange={(e) => setForm({ ...form, institutionType: e.target.value })}><option value="university">University</option><option value="affiliated-college">Affiliated college</option><option value="deemed-university">Deemed university</option></Select></Field>
            <div className="sm:col-span-2"><Button type="submit" disabled={form.name.length < 3 || form.city.length < 2 || form.state.length < 2} loading={add.isPending}>Add college</Button></div>
          </form>
          <ErrorNote error={add.error} className="mt-3" />
        </Panel>
        <CsvImport />
      </div>

      <div className="mb-3 mt-8 flex flex-wrap items-center gap-3">
        <Input className="max-w-sm" placeholder="Search name, city, state or website" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search colleges" />
        <Tabs value={visibility} onChange={(v) => { setVisibility(v); setPage(1); }} options={[{ value: "all", label: "All" }, { value: "public", label: "Visible" }, { value: "hidden", label: "Hidden" }]} />
        <p className="ml-auto text-sm text-slate">{list.data ? `${list.data.total.toLocaleString("en-IN")} colleges` : ""}</p>
      </div>
      <Panel pad={false} className="overflow-x-auto">
        {list.isLoading ? <div className="p-6"><LoadingRows /></div> : (
          <table className="table-base min-w-[880px]">
            <thead><tr><th>College</th><th>Programmes</th><th>Official website</th><th className="text-right">Fee</th><th>Status</th><th className="w-32">Visibility</th></tr></thead>
            <tbody>
              {list.data?.results.map((c) => (
                <tr key={c.id}>
                  <td>
                    {c.visibility === "public" ? <Link to={`/app/colleges/${c.slug}`} className="font-semibold text-ink hover:text-brand">{c.name}</Link> : <span className="font-semibold text-ink">{c.name}</span>}
                    <p className="text-xs text-slate">{c.city}, {c.state}. {c.discovered ? "Found by discovery. " : ""}Updated {dateShort(c.updatedAt)}</p>
                  </td>
                  <td className="text-xs">{c.courses.join(", ") || "—"}</td>
                  <td><Input className="h-8 text-xs" defaultValue={c.website ?? ""} placeholder="Not set" onBlur={(e) => e.target.value !== (c.website ?? "") && update.mutate({ id: c.id, body: { website: e.target.value } })} aria-label={`Website for ${c.name}`} /></td>
                  <td className="num text-right">{inr(c.programmeFee)}</td>
                  <td><span className={c.scrapedAt ? "chip-brand" : "chip-neutral"}>{c.scrapedAt ? "Scraped" : c.dataStatus === "seeded-research" && !c.discovered ? "Researched" : "Not scraped"}</span></td>
                  <td>
                    <Select className="h-8 text-[13px]" value={c.visibility} onChange={(e) => update.mutate({ id: c.id, body: { visibility: e.target.value } })} aria-label={`Visibility of ${c.name}`}>
                      <option value="public">Visible</option><option value="hidden">Hidden</option>
                    </Select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
      {pages > 1 && (
        <div className="mt-4 flex items-center justify-end gap-2">
          <span className="mr-2 text-sm text-slate">Page {page} of {pages}</span>
          <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft className="h-4 w-4" /></Button>
          <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}><ChevronRight className="h-4 w-4" /></Button>
        </div>
      )}
      <ErrorNote error={update.error} className="mt-3" />
    </div>
  );
}

function CsvImport() {
  const qc = useQueryClient();
  const [csv, setCsv] = useState("");
  const [visibility, setVisibility] = useState<"hidden" | "public">("hidden");
  const imp = useMutation({ mutationFn: () => post<{ created: number; skipped: number; total: number }>("/admin/colleges/import", { csv, visibility }), onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-colleges"] }) });
  return (
    <Panel>
      <PanelTitle sub="For official lists such as AISHE, UGC or state university exports. Duplicates (same name and city, or same website) are skipped.">
        <span className="inline-flex items-center gap-2"><Upload className="h-4 w-4 text-brand" /> Import colleges from CSV</span>
      </PanelTitle>
      <input type="file" accept=".csv,text/csv" className="mb-3 block text-sm" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setCsv(await f.text()); }} aria-label="CSV file" />
      <Textarea rows={5} value={csv} onChange={(e) => setCsv(e.target.value)} placeholder={"name,city,state,website,type,ownership,programmes\nABC College,Pune,Maharashtra,abc.ac.in,college,private,BCA;BBA"} className="font-mono text-xs" aria-label="CSV contents" />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <Select className="h-9 w-56" value={visibility} onChange={(e) => setVisibility(e.target.value as "hidden" | "public")} aria-label="Visibility for imported colleges">
          <option value="hidden">Import as hidden (recommended)</option><option value="public">Import as visible</option>
        </Select>
        <Button onClick={() => imp.mutate()} loading={imp.isPending} disabled={csv.length < 10}>Import</Button>
      </div>
      {imp.data && <p className="mt-3 text-sm text-success">{imp.data.created} added, {imp.data.skipped} skipped of {imp.data.total} rows.</p>}
      <ErrorNote error={imp.error} className="mt-3" />
    </Panel>
  );
}
