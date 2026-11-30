import { Link } from "react-router-dom";
import { Logo } from "@/components/brand";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 px-5 text-center">
      <Logo />
      <h1 className="text-4xl font-normal">This page doesn't exist</h1>
      <p className="text-slate">The link may be old, or the address may have a typo.</p>
      <Link to="/" className="btn-primary">
        Go to the home page
      </Link>
    </div>
  );
}
