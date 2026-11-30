import type { ReactNode } from "react";
import { useAuth } from "@/lib/auth";
import { EmptyState } from "@/components/ui";

export function AdminOnly({ children }: { children: ReactNode }) {
  const { me } = useAuth();
  if (me?.user.role !== "admin") return <EmptyState title="Admins only" body="Ask an admin to grant your account the admin role, or add your email to ADMIN_EMAILS on the server." />;
  return <>{children}</>;
}

export function Gauge({ used, cap }: { used: number; cap: number }) {
  const pct = cap ? Math.min(100, (used / cap) * 100) : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between">
        <p className="num text-3xl font-semibold text-ink">{used}<span className="text-base font-normal text-slate"> / {cap}</span></p>
        <p className="text-xs text-slate">credits used under the cap</p>
      </div>
      <div className="mt-2 h-2 overflow-hidden rounded-full bg-parchment"><div className={pct > 80 ? "h-full bg-danger" : "h-full bg-success"} style={{ width: `${pct}%` }} /></div>
    </div>
  );
}
