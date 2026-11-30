/**
 * Chart tokens for the purple theme. Categorical palette validated with the dataviz validator
 * (light mode, white surface): lightness band, chroma floor, CVD separation (worst ΔE 11.1),
 * normal-vision floor and contrast all pass. Assign in fixed order; never cycle.
 */
export const SERIES = ["#6555E2", "#008C7A", "#C27C1A", "#C2417A"] as const;
export const SINGLE = "#6555E2";
export const GRID = "#EEEDF4";
export const AXIS = { fontSize: 12, fill: "#6E6B85" };
export const TOOLTIP = {
  contentStyle: { borderRadius: 12, border: "1px solid #ECEBF2", fontSize: 12, boxShadow: "0 12px 32px -12px rgba(30,27,57,0.25)" },
  labelStyle: { color: "#1E1B39", fontWeight: 600 },
  cursor: { fill: "rgba(101,85,226,0.06)" },
};

/** Keeps legend entries in series order (Recharts sorts them by name otherwise). */
export const keepOrder = (names: string[]) => (item: { value?: unknown }) => names.indexOf(String(item.value));
