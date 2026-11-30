import { Component, type ReactNode } from "react";

/** Last line of defence: an unexpected error shows a recovery screen instead of a blank page. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  componentDidCatch(error: Error) {
    console.error("[app] crashed:", error);
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-6">
        <div className="max-w-md rounded-2xl bg-white p-8 text-center shadow-card">
          <h1 className="text-2xl font-bold text-ink">Something went wrong</h1>
          <p className="mt-2 text-sm text-slate">This page hit an unexpected problem. Reloading usually fixes it. If it keeps happening, the server may be starting up; wait a minute and try again.</p>
          <div className="mt-6 flex justify-center gap-3">
            <button className="btn-primary" onClick={() => window.location.reload()}>Reload</button>
            <a className="btn-outline" href="/">Go to home</a>
          </div>
        </div>
      </div>
    );
  }
}
