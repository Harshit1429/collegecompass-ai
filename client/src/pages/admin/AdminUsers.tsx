import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { get, patch } from "@/lib/api";
import { dateShort } from "@/lib/format";
import { ErrorNote, LoadingRows, PageHeader, Panel, Select } from "@/components/ui";
import { AdminOnly } from "./shared";

interface U { id: string; email?: string; role: string; demo: boolean; createdAt?: string; name: string | null; status: string | null }

export default function AdminUsers() {
  return <AdminOnly><Inner /></AdminOnly>;
}

function Inner() {
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["admin-users"], queryFn: () => get<{ results: U[] }>("/admin/users") });
  const role = useMutation({ mutationFn: (v: { id: string; role: string }) => patch(`/admin/users/${v.id}`, { role: v.role }), onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-users"] }) });
  return (
    <div>
      <PageHeader title="Users" lead="Accounts and roles. Student profile details stay private and aren't shown here." />
      <ErrorNote error={q.error ?? role.error} className="mb-4" />
      {q.isLoading ? <LoadingRows /> : (
        <Panel pad={false}>
          <table className="table-base">
            <thead><tr><th>Name</th><th>Email</th><th>Stage</th><th>Joined</th><th className="w-40">Role</th></tr></thead>
            <tbody>
              {q.data?.results.map((u) => (
                <tr key={u.id}>
                  <td className="font-semibold text-navy">{u.name ?? "—"}{u.demo && <span className="chip-neutral ml-2">demo</span>}</td>
                  <td className="text-slate">{u.email ?? "—"}</td>
                  <td className="capitalize text-slate">{u.status?.replace("-", " ") ?? "Not onboarded"}</td>
                  <td className="text-slate">{dateShort(u.createdAt)}</td>
                  <td><Select className="h-8 text-[13px]" value={u.role} onChange={(e) => role.mutate({ id: u.id, role: e.target.value })} aria-label={`Role for ${u.email}`}><option value="student">Student</option><option value="admin">Admin</option></Select></td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}
    </div>
  );
}
