import { useState } from "react";
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3, BookOpen, Briefcase, Building2, Calculator, ClipboardCheck, Code2, Compass, Database, FileSearch, GitCompare, GraduationCap,
  LayoutDashboard, LogOut, Search, Globe2, Compass as CompassIcon, Map, Menu, MessageSquare, Mic, Bell, Route, ShieldCheck, Target, User, Users, Award, X,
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
      { to: "/app/admin/campaigns", label: "India campaigns", icon: Globe2 },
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
  const navigate = useNavigate();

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

  const initials = name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const stageLabel = status === "pre-admission" ? "Choosing a college" : status === "graduate" ? "Graduate" : me?.profile?.academic.degree ? `${me.profile.academic.degree}, year ${me.profile.academic.currentYear ?? "?"}` : "Student";

  const nav = (
    <nav className="flex-1 space-y-5 overflow-y-auto px-4 py-4" aria-label="App">
      {order.map((g) => (
        <div key={g}>
          <p className="px-3 pb-1.5 text-2xs font-semibold text-slate-300">{groups[g].title}</p>
          <div className="space-y-0.5">
            {groups[g].items.map((i) => (
              <NavLink
                key={i.to}
                to={i.to}
                end={i.end}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  cx("flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13.5px] font-semibold transition-colors", isActive ? "bg-brand-50 text-brand-700" : "text-slate hover:bg-stone-50 hover:text-ink")
                }
              >
                {({ isActive }) => (
                  <>
                    <i.icon className={cx("h-[18px] w-[18px]", isActive ? "text-brand" : "text-slate-300")} aria-hidden />
                    {i.label}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[264px_1fr]">
      <aside className={cx("fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col border-r border-stone bg-white transition-transform lg:sticky lg:top-0 lg:h-screen lg:translate-x-0", open ? "translate-x-0" : "-translate-x-full")}>
        <div className="flex h-[72px] items-center justify-between px-6">
          <Logo to="/app" />
          <button className="text-slate lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu">
            <X className="h-5 w-5" />
          </button>
        </div>
        {nav}
        <div className="m-4 rounded-2xl bg-gradient-to-br from-brand-50 to-brand-100 p-4">
          {me?.user.role === "admin" && <ServiceStatus />}
          <div className={cx("flex items-center gap-3", me?.user.role === "admin" && "mt-3 border-t border-brand-200/60 pt-3")}>
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">{initials}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-ink">{name}</p>
              <p className="truncate text-2xs text-slate">{me?.user.email ?? (mode === "demo" ? "Guest" : "")}</p>
            </div>
            <button onClick={() => logout()} className="rounded-lg p-2 text-slate hover:bg-white hover:text-ink" aria-label="Sign out" title="Sign out">
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>
      {open && <div className="fixed inset-0 z-40 bg-ink/30 lg:hidden" onClick={() => setOpen(false)} aria-hidden />}
      <div className="min-w-0">
        <header className="sticky top-0 z-30 flex h-[72px] items-center gap-3 border-b border-stone/70 bg-canvas/90 px-4 backdrop-blur sm:px-8">
          <button onClick={() => setOpen(true)} aria-label="Open menu" className="rounded-lg p-2 text-ink hover:bg-white lg:hidden">
            <Menu className="h-5 w-5" />
          </button>
          <form
            className="relative hidden max-w-md flex-1 sm:block"
            onSubmit={(e) => {
              e.preventDefault();
              const q = new FormData(e.currentTarget).get("q");
              if (q) navigate(`/app/colleges?q=${encodeURIComponent(String(q))}`);
            }}
          >
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-slate-300" />
            <input name="q" placeholder="Search colleges, cities, courses…" aria-label="Search colleges" className="h-10 w-full rounded-xl border border-stone bg-white pl-10 pr-3 text-sm outline-none placeholder:text-slate-300 focus:border-brand focus:ring-4 focus:ring-brand/10" />
          </form>
          <div className="ml-auto flex items-center gap-3">
            <NavLink to="/app/notifications" className="relative rounded-xl border border-stone bg-white p-2.5 text-slate hover:text-brand" aria-label="Reminders">
              <Bell className="h-4 w-4" />
            </NavLink>
            <NavLink to="/app/profile" className="flex items-center gap-2.5 rounded-xl border border-stone bg-white py-1.5 pl-1.5 pr-3 hover:border-brand-300">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-white">{initials}</span>
              <span className="hidden text-left leading-tight md:block">
                <span className="block text-[13px] font-bold text-ink">{name.split(" ")[0]}</span>
                <span className="block text-2xs text-slate">{stageLabel}</span>
              </span>
            </NavLink>
          </div>
        </header>
        {mode === "demo" && (
          <div className="border-b border-warn/15 bg-warn-50 px-8 py-2 text-xs text-warn">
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
    <div className="grid min-h-screen lg:grid-cols-[264px_1fr]">
      <div className="hidden border-r border-stone bg-white lg:block" />
      <div className="space-y-4 p-10">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-4 w-96" />
        <Skeleton className="h-48 w-full" />
      </div>
    </div>
  );
}
