import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useAuth } from "@/lib/auth";
import { Button, Field, Input } from "@/components/ui";

const firebaseMessage = (e: unknown) => {
  const code = (e as { code?: string }).code ?? "";
  if (code.includes("invalid-credential") || code.includes("wrong-password") || code.includes("user-not-found")) return "Email or password is incorrect.";
  if (code.includes("email-already-in-use")) return "An account with this email already exists. Sign in instead.";
  if (code.includes("weak-password")) return "Use at least 6 characters for your password.";
  if (code.includes("popup-closed")) return "The Google sign-in window was closed before finishing.";
  if (code.includes("too-many-requests")) return "Too many attempts. Wait a few minutes and try again.";
  return "Sign-in failed. Check your connection and try again.";
};

function Shell({ title, lead, children, foot }: { title: string; lead: string; children: React.ReactNode; foot: React.ReactNode }) {
  return (
    <div className="mx-auto grid max-w-5xl gap-8 px-5 py-12 md:grid-cols-[1fr_420px] md:py-16">
      <div className="relative hidden overflow-hidden rounded-3xl bg-gradient-to-br from-brand to-brand-700 p-10 text-white shadow-brand md:block">
        <div aria-hidden className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-lavender/30 blur-2xl" />
        <h1 className="relative text-[2.2rem] font-extrabold leading-tight text-white">{title}</h1>
        <p className="relative mt-3 max-w-md text-white/80">{lead}</p>
        <ul className="relative mt-10 space-y-4 text-sm">
          {["Find colleges across India with sourced fees and placements", "Get a semester-by-semester plan for your degree", "Free courses first, projects, internships and interview practice"].map((t) => (
            <li key={t} className="flex items-start gap-3"><span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white/20 text-[11px] font-bold">✓</span>{t}</li>
          ))}
        </ul>
      </div>
      <div className="panel panel-pad self-center">
        <h1 className="mb-6 text-2xl md:hidden">{title}</h1>
        {children}
        <p className="mt-6 text-sm text-slate">{foot}</p>
      </div>
    </div>
  );
}

const demoSchema = z.object({ name: z.string().min(1, "Enter your name"), email: z.string().email("Enter a valid email") });
const loginSchema = z.object({ email: z.string().email("Enter a valid email"), password: z.string().min(6, "At least 6 characters") });
const registerSchema = loginSchema.extend({ name: z.string().min(1, "Enter your name") });

function DemoForm({ submitLabel }: { submitLabel: string }) {
  const { signInDemo } = useAuth();
  const nav = useNavigate();
  const loc = useLocation() as { state?: { from?: string } };
  const f = useForm<z.infer<typeof demoSchema>>({ resolver: zodResolver(demoSchema) });
  return (
    <form
      className="space-y-4"
      onSubmit={f.handleSubmit((v) => {
        signInDemo(v.name, v.email);
        nav(loc.state?.from ?? "/app");
      })}
    >
      <p className="rounded bg-warn-50 px-3 py-2 text-xs text-warn">Firebase Auth isn't configured on this build, so this is a demo sign-in. Accounts are identified by email only.</p>
      <Field label="Name" error={f.formState.errors.name?.message}>
        <Input {...f.register("name")} autoComplete="name" />
      </Field>
      <Field label="Email" error={f.formState.errors.email?.message}>
        <Input {...f.register("email")} type="email" autoComplete="email" />
      </Field>
      <Button className="w-full" type="submit">
        {submitLabel}
      </Button>
    </form>
  );
}

function GoogleButton() {
  const { signInGoogle } = useAuth();
  const nav = useNavigate();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Button
        variant="outline"
        className="w-full"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          setErr(null);
          try {
            await signInGoogle();
            nav("/app");
          } catch (e) {
            setErr(firebaseMessage(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden>
          <path fill="#4285F4" d="M23 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.2-2 3.4-5 3.4-8.5Z" />
          <path fill="#34A853" d="M12 23.5c3.1 0 5.7-1 7.6-2.8l-3.7-2.9c-1 .7-2.3 1.1-3.9 1.1-3 0-5.5-2-6.4-4.7H1.8v3a11.5 11.5 0 0 0 10.2 6.3Z" />
          <path fill="#FBBC05" d="M5.6 14.2a6.9 6.9 0 0 1 0-4.4v-3H1.8a11.5 11.5 0 0 0 0 10.4l3.8-3Z" />
          <path fill="#EA4335" d="M12 5.1c1.7 0 3.2.6 4.4 1.7l3.3-3.3A11.5 11.5 0 0 0 1.8 6.8l3.8 3C6.5 7.1 9 5.1 12 5.1Z" />
        </svg>
        Continue with Google
      </Button>
      {err && <p className="mt-2 text-xs text-danger">{err}</p>}
      <div className="my-5 flex items-center gap-3 text-xs text-slate">
        <span className="h-px flex-1 bg-stone" />
        or with email
        <span className="h-px flex-1 bg-stone" />
      </div>
    </>
  );
}

export function Login() {
  const { mode, signedIn, signInEmail } = useAuth();
  const nav = useNavigate();
  const [err, setErr] = useState<string | null>(null);
  const f = useForm<z.infer<typeof loginSchema>>({ resolver: zodResolver(loginSchema) });
  if (signedIn) return <Navigate to="/app" replace />;
  return (
    <Shell title="Welcome back" lead="Pick up where you left off: your plan, saved colleges and applications are waiting." foot={<>New here? <Link to="/register" className="link">Create an account</Link></>}>
      {mode === "demo" ? (
        <DemoForm submitLabel="Sign in" />
      ) : (
        <>
          <GoogleButton />
          <form
            className="space-y-4"
            onSubmit={f.handleSubmit(async (v) => {
              setErr(null);
              try {
                await signInEmail(v.email, v.password);
                nav("/app");
              } catch (e) {
                setErr(firebaseMessage(e));
              }
            })}
          >
            <Field label="Email" error={f.formState.errors.email?.message}>
              <Input {...f.register("email")} type="email" autoComplete="email" />
            </Field>
            <Field label="Password" error={f.formState.errors.password?.message}>
              <Input {...f.register("password")} type="password" autoComplete="current-password" />
            </Field>
            {err && <p className="text-sm text-danger">{err}</p>}
            <Button className="w-full" type="submit" loading={f.formState.isSubmitting}>
              Sign in
            </Button>
          </form>
        </>
      )}
    </Shell>
  );
}

export function Register() {
  const { mode, signedIn, registerEmail } = useAuth();
  const nav = useNavigate();
  const [err, setErr] = useState<string | null>(null);
  const f = useForm<z.infer<typeof registerSchema>>({ resolver: zodResolver(registerSchema) });
  if (signedIn) return <Navigate to="/app" replace />;
  return (
    <Shell title="Create your profile" lead="Two minutes now saves hours later. Your profile shapes every recommendation, and you can change it any time." foot={<>Already have an account? <Link to="/login" className="link">Sign in</Link></>}>
      {mode === "demo" ? (
        <DemoForm submitLabel="Create account" />
      ) : (
        <>
          <GoogleButton />
          <form
            className="space-y-4"
            onSubmit={f.handleSubmit(async (v) => {
              setErr(null);
              try {
                await registerEmail(v.name, v.email, v.password);
                nav("/app/onboarding");
              } catch (e) {
                setErr(firebaseMessage(e));
              }
            })}
          >
            <Field label="Name" error={f.formState.errors.name?.message}>
              <Input {...f.register("name")} autoComplete="name" />
            </Field>
            <Field label="Email" error={f.formState.errors.email?.message}>
              <Input {...f.register("email")} type="email" autoComplete="email" />
            </Field>
            <Field label="Password" hint="At least 6 characters" error={f.formState.errors.password?.message}>
              <Input {...f.register("password")} type="password" autoComplete="new-password" />
            </Field>
            {err && <p className="text-sm text-danger">{err}</p>}
            <Button className="w-full" type="submit" loading={f.formState.isSubmitting}>
              Create account
            </Button>
          </form>
        </>
      )}
    </Shell>
  );
}
