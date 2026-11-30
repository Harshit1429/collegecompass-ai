export const inr = (n: number | null | undefined, opts: { compact?: boolean } = {}) => {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  if (opts.compact !== false && n >= 100000) return `₹${(n / 100000).toFixed(2).replace(/\.?0+$/, "")} L`;
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
};

export const lpa = (n: number | null | undefined) => (n === null || n === undefined ? "—" : `₹${n} LPA`);

export const dateShort = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }) : "—";

export const relative = (iso?: string | null) => {
  if (!iso) return "—";
  const d = (Date.now() - Date.parse(iso)) / 1000;
  if (d < 60) return "just now";
  if (d < 3600) return `${Math.floor(d / 60)} min ago`;
  if (d < 86400) return `${Math.floor(d / 3600)} h ago`;
  return dateShort(iso);
};

export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2));

export const cx = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");
