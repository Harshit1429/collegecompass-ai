/**
 * National scholarships, from official scheme documents (checked 30 Nov 2026).
 * Amounts and limits can change each year: every record links to its official source and the
 * National Scholarship Portal, and the UI tells students to confirm the current notice.
 */
export interface Scholarship {
  id: string;
  name: string;
  provider: string;
  amount: string;
  amountPerYearInr: number | null;
  level: ("UG" | "PG" | "Diploma")[];
  who: string;
  eligibility: string[];
  criteria: { girlsOnly?: boolean; disability?: boolean; maxFamilyIncomeInr?: number; minClass12Percentile?: number; technicalOnly?: boolean };
  documents: string[];
  applyAt: string;
  sources: { label: string; url: string }[];
  window: string;
}

export const seedScholarships: Scholarship[] = [
  {
    id: "aicte-pragati",
    name: "AICTE Pragati Scholarship for Girls (Degree)",
    provider: "AICTE, Ministry of Education",
    amount: "₹50,000 per year, for every year of study",
    amountPerYearInr: 50000,
    level: ["UG", "Diploma"],
    who: "Girl students in the first year (or second year via lateral entry) of an AICTE-approved technical degree or diploma.",
    eligibility: [
      "Admitted to an AICTE-approved institution in a technical degree or diploma programme",
      "Family income from all sources up to ₹8 lakh per year",
      "Up to two girl children per family",
      "Not receiving another government scholarship",
    ],
    criteria: { girlsOnly: true, maxFamilyIncomeInr: 800000, technicalOnly: true },
    documents: ["Class 10 and 12 marksheets", "Admission letter and fee receipt", "Income certificate from a competent authority", "Aadhaar-linked bank account", "Institute verification on NSP"],
    applyAt: "https://scholarships.gov.in/",
    sources: [
      { label: "Pragati FAQ on National Scholarship Portal", url: "https://Scholarships.Gov.In/public/schemeGuidelines/AICTE/AICTE_2010_F.pdf" },
      { label: "AICTE scheme page", url: "https://aicte.gov.in/sites/default/files/pragatisaksham.pdf" },
    ],
    window: "Applications open on NSP once a year, usually from the second half of the year. Check NSP for the current deadline.",
  },
  {
    id: "aicte-saksham",
    name: "AICTE Saksham Scholarship for Specially-Abled Students (Degree)",
    provider: "AICTE, Ministry of Education",
    amount: "₹50,000 per year, for every year of study",
    amountPerYearInr: 50000,
    level: ["UG", "Diploma"],
    who: "Students with a disability of 40% or more in the first year (or second year via lateral entry) of an AICTE-approved technical degree or diploma.",
    eligibility: [
      "Disability of not less than 40%",
      "Admitted to an AICTE-approved institution in a technical degree or diploma programme",
      "Selection on merit in the qualifying examination",
      "Family income limit as per the current AICTE guidelines",
    ],
    criteria: { disability: true, technicalOnly: true },
    documents: ["Disability certificate", "Class 10 and 12 marksheets", "Admission letter", "Income certificate", "Aadhaar-linked bank account"],
    applyAt: "https://scholarships.gov.in/",
    sources: [
      { label: "AICTE Saksham guidelines (degree)", url: "https://www.skit.ac.in/images/AICTE_2012_G.pdf" },
      { label: "myScheme: Saksham (Degree)", url: "https://myscheme.gov.in/schemes/sak-deg" },
    ],
    window: "Applications open on NSP once a year. Check NSP for the current deadline.",
  },
  {
    id: "csss-pm-usp",
    name: "Central Sector Scheme of Scholarship for College and University Students (PM-USP CSSS)",
    provider: "Department of Higher Education, Ministry of Education",
    amount: "₹12,000 per year for the first three years of graduation; ₹20,000 per year at postgraduate level (per current guidelines; confirm on NSP)",
    amountPerYearInr: 12000,
    level: ["UG", "PG"],
    who: "Meritorious students from lower-income families pursuing a regular degree.",
    eligibility: [
      "Above the 80th percentile of successful candidates in your stream in your Class 12 board",
      "Pursuing a regular (not distance or correspondence) degree at a recognised institution",
      "Gross family income up to ₹4.5 lakh per year (2024 guidelines)",
      "Not receiving another scholarship or fee-waiver scheme",
    ],
    criteria: { maxFamilyIncomeInr: 450000, minClass12Percentile: 80 },
    documents: ["Class 12 marksheet", "Income certificate (fresh applicants)", "Aadhaar or alternative identifier", "Bank account details", "Institute verification on NSP"],
    applyAt: "https://scholarships.gov.in/",
    sources: [
      { label: "CSSS guidelines (Feb 2024), NSP", url: "https://scholarships.gov.in/public/schemeGuidelines/CSSS_GUIDLINES_06022024.pdf" },
      { label: "myScheme: PM-USP CSSS", url: "https://myscheme.gov.in/schemes/csss-cus" },
    ],
    window: "Applications open on NSP once a year. Check NSP for the current deadline.",
  },
];
