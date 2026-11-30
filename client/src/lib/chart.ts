/**
 * Chart tokens. Categorical palette validated with the dataviz validator (light mode, white surface):
 * lightness band, chroma floor, CVD separation (worst ΔE 9.9), normal-vision floor and contrast all pass.
 * Assign in fixed order; never cycle.
 */
export const SERIES = ["#2563A8", "#B07A1F", "#0F8A7A", "#C0533F"] as const;
export const SINGLE = "#172B3A";
export const GRID = "#E7E3DA";
export const AXIS = { fontSize: 12, fill: "#697782" };
export const TOOLTIP = {
  contentStyle: { borderRadius: 6, border: "1px solid #D9D5CC", fontSize: 12, boxShadow: "0 12px 32px -12px rgba(23,43,58,0.28)" },
  labelStyle: { color: "#172B3A", fontWeight: 600 },
  cursor: { fill: "rgba(23,43,58,0.05)" },
};

/** Keeps legend entries in series order (Recharts sorts them by name otherwise). */
export const keepOrder = (names: string[]) => (item: { value?: unknown }) => names.indexOf(String(item.value));
