import { NavLink, Outlet, Link } from "react-router-dom";
import { Logo } from "@/components/brand";
import { useAuth } from "@/lib/auth";
import { cx } from "@/lib/format";

const nav = [
  { to: "/course-finder", label: "Course finder" },
  { to: "/colleges", label: "Colleges" },
  { to: "/compare", label: "Compare" },
  { to: "/courses", label: "Courses" },
  { to: "/scholarships", label: "Scholarships" },
  { to: "/how-it-works", label: "How it works" },
  { to: "/about", label: "About" },
];

export default function PublicLayout() {
  const { signedIn } = useAuth();
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-40 border-b border-stone/80 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-5">
          <Logo />
          <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
            {nav.map((n) => (
              <NavLink key={n.to} to={n.to} className={({ isActive }) => cx("rounded-lg px-3 py-2 text-sm font-semibold transition-colors", isActive ? "bg-brand-50 text-brand-700" : "text-slate hover:text-ink")}>
                {n.label}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            {signedIn ? (
              <Link to="/app" className="btn-primary btn-sm">
                Open dashboard
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn-ghost btn-sm">
                  Sign in
                </Link>
                <Link to="/register" className="btn-primary btn-sm">
                  Create account
                </Link>
              </>
            )}
          </div>
        </div>
        <nav className="flex gap-1 overflow-x-auto border-t border-stone/60 px-3 py-1.5 md:hidden" aria-label="Main mobile">
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} className={({ isActive }) => cx("shrink-0 rounded px-3 py-1.5 text-[13px] font-medium", isActive ? "bg-parchment text-ink" : "text-slate")}>
              {n.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-stone bg-parchment/60">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 text-sm text-slate md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <Logo />
            <p className="mt-3 max-w-sm">Guidance for the whole student journey, from choosing a college to the first job. Every college figure shows where it came from.</p>
          </div>
          <div className="space-y-2">
            <p className="font-semibold text-ink">Explore</p>
            {nav.slice(0, 3).map((n) => (
              <Link key={n.to} to={n.to} className="block hover:text-ink">
                {n.label}
              </Link>
            ))}
          </div>
          <div className="space-y-2">
            <p className="font-semibold text-ink">Our data promise</p>
            <p>We never invent fees, packages or deadlines. Missing data is shown as missing. Recommendations never guarantee admission or a job.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
