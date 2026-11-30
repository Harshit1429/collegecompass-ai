import { useState } from "react";
import { Navigate, NavLink, Outlet, useLocation } from "react-router-dom";
import {
  BarChart3, BookOpen, Briefcase, Building2, Calculator, ClipboardCheck, Code2, Compass, Database, FileSearch, GitCompare, GraduationCap,
  LayoutDashboard, LogOut, Compass as CompassIcon, Map, Menu, MessageSquare, Mic, Bell, Route, ShieldCheck, Target, User, Users, Award, X,
} from "lucide-react";
import { Logo, ServiceStatus } from "@/components/brand";
import { useAuth, demoName } from "@/lib/auth";
import { cx } from "@/lib/format";
import { Skeleton } from "@/components/ui";

type Item = { to: string; label: string; icon: typeof Compass; end?: boolean };

const groups: Record<string, { title: string; items: Item[] }> = {
  overview: {
    title: "Overview",
    items: [
      { to: "/app", label: "Dashboard", icon: LayoutDashboard, end: true },
      { to: "/app/journey", label: "My journey", icon: Route },
      { to: "/app/assistant", label: "Assistant", icon: MessageSquare },
    ],
  },
  discover: {
    title: "Colleges & admission",
    items: [
      { to: "/app/course-finder", label: "Course finder", icon: CompassIcon },
      { to: "/app/colleges", label: "Find colleges", icon: Building2 },
      { to: "/app/compare", label: "Compare", icon: GitCompare },
      { to: "/app/admission", label: "Admission", icon: ClipboardCheck },
      { to: "/app/finance", label: "Financial planner", icon: Calculator },
      { to: "/app/scholarships", label: "Scholarships", icon: Award },
    ],
  },
  learn: {
    title: "Learn & build",
    items: [
      { to: "/app/roadmap", label: "Learning roadmap", icon: Map },
      { to: "/app/courses", label: "Courses", icon: BookOpen },
      { to: "/app/projects", label: "Projects", icon: Code2 },
    ],
  },
  prepare: {
    title: "Careers",
    items: [
      { to: "/app/opportunities", label: "Internships & jobs", icon: Briefcase },
      { to: "/app/placement", label: "Placement prep", icon: Target },
      { to: "/app/interview", label: "Interview practice", icon: Mic },
      { to: "/app/career", label: "Career & higher ed", icon: GraduationCap },
    ],
  },
  account: {
    title: "Account",
    items: [
      { to: "/app/profile", label: "Profile & settings", icon: User },
      { to: "/app/notifications", label: "Reminders", icon: Bell },
    ],
  },
  admin: {
    title: "Admin",
    items: [
      { to: "/app/admin", label: "Admin overview", icon: BarChart3, end: true },
      { to: "/app/admin/scraping", label: "Scraping", icon: FileSearch },
      { to: "/app/admin/verification", label: "Source verification", icon: ShieldCheck },
      { to: "/app/admin/colleges", label: "Colleges", icon: Database },
      { to: "/app/admin/users", label: "Users", icon: Users },
    ],
  },
};

export default function AppLayout() {
  const { signedIn, ready, me, meLoading, logout, mode } = useAuth();
  const [open, setOpen] = useState(false);
  const loc = useLocation();

  if (!ready) return <FullPageSkeleton />;
  if (!signedIn) return <Navigate to="/login" state={{ from: loc.pathname }} replace />;
  if (meLoading) return <FullPageSkeleton />;
  if (me && !me.profile && loc.pathname !== "/app/onboarding") return <Navigate to="/app/onboarding" replace />;
  if (loc.pathname === "/app/onboarding") return <Outlet />;

  const status = me?.profile?.status;
  // Navigation order follows the student's stage: applicants see colleges first, students see learning first.
  const order = status === "pre-admission" ? ["overview", "discover", "learn", "prepare", "account"] : ["overview", "learn", "prepare", "discover", "account"];
  if (me?.user.role === "admin") order.push("admin");
  const name = me?.profile?.name ?? demoName() ?? me?.user.email ?? "Student";

  const nav = (
    <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5" aria-label="App">
      {order.map((g) => (
        <div key={g}>
          <p className="px-3 pb-1.5 text-2xs font-semibold text-ivory/45">{groups[g].title}</p>
          {groups[g].items.map((i) => (
            <NavLink
              key={i.to}
              to={i.to}
              end={i.end}
              onClick={() => setOpen(false)}
              className={({ isActive }) =>
                cx("flex items-center gap-3 rounded px-3 py-2 text-[13.5px] font-medium transition-colors", isActive ? "bg-ivory/10 text-ivory" : "text-ivory/70 hover:bg-ivory/5 hover:text-ivory")
              }
            >
              {({ isActive }) => (
                <>
                  <i.icon className={cx("h-4 w-4", isActive ? "text-gold" : "")} aria-hidden />
                  {i.label}
                </>
              )}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[256px_1fr]">
      <aside className={cx("fixed inset-y-0 left-0 z-50 flex w-64 flex-col bg-navy transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0", open ? "translate-x-0" : "-translate-x-full")}>
        <div className="flex h-16 items-center justify-between border-b border-ivory/10 px-5">
          <Logo light to="/app" />
          <button className="text-ivory/70 lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
            <X className="h-5 w-5" />
          </button>
        </div>
        {nav}
        <div className="border-t border-ivory/10 px-5 py-4">
          <ServiceStatus dark />
          <div className="mt-4 flex items-center justify-between">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ivory">{name}</p>
              <p className="truncate text-2xs text-ivory/50">{mode === "demo" ? "Demo account" : me?.user.email}</p>
            </div>
            <button onClick={() => logout()} className="rounded p-2 text-ivory/60 hover:bg-ivory/10 hover:text-ivory" aria-label="Sign out" title="Sign out">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-40 bg-navy/40 lg:hidden" onClick={() => setOpen(false)} aria-hidden />}
      <div className="min-w-0">
        <div className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-stone bg-ivory/95 px-4 backdrop-blur lg:hidden">
          <button onClick={() => setOpen(true)} aria-label="Open menu" className="rounded p-2 text-navy hover:bg-parchment">
            <Menu className="h-5 w-5" />
          </button>
          <Logo to="/app" />
        </div>
        {mode === "demo" && (
          <div className="border-b border-gold-100 bg-gold-50 px-6 py-2 text-xs text-bronze">
            Demo sign-in: Firebase Auth is not configured on this build, so accounts are identified by email only. Do not enter personal data.
          </div>
        )}
        <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8 lg:py-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function FullPageSkeleton() {
  return (
    <div className="grid min-h-screen lg:grid-cols-[256px_1fr]">
      <div className="hidden bg-navy lg:block" />
      <div className="space-y-4 p-10">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-4 w-96" />
        <Skeleton className="h-48 w-full" />
      </div>
    </div>
  );
}
