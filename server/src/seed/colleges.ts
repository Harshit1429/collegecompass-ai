import type { College, Fact } from "../types/domain";

/**
 * Seed colleges for the MVP: BCA programmes in Jaipur.
 *
 * Every number below was collected by manual web research on 2026-11-29 from the public
 * page in `sourceUrl`. They are THIRD-PARTY AGGREGATOR figures (Shiksha, Collegedunia,
 * Careers360, CollegeDekho, GetMyUni) and are marked `unverified`. Where sources disagree,
 * both values are kept so the UI shows the conflict instead of hiding it.
 *
 * Run the Scrapingdog extraction pipeline against each college's official website
 * (Admin → Scraping) to add official values, then verify them in Admin → Source verification.
 * Fields with no reliable source are left empty on purpose.
 */

const AT = "2026-11-29T00:00:00.000Z";

function agg<T>(value: T, sourceName: string, sourceUrl: string, reportingPeriod?: string, note?: string): Fact<T> {
  return {
    value,
    sourceName,
    sourceUrl,
    sourceCategory: "aggregator",
    reportingPeriod,
    extractedAt: AT,
    method: "manual-research",
    status: "unverified",
    note,
  };
}

const base = { state: "Rajasthan", city: "Jaipur", dataStatus: "seeded-research" as const, visibility: "public" as const, lastVerifiedAt: null, updatedAt: AT };

export const seedColleges: College[] = [
  {
    ...base,
    id: "manipal-university-jaipur",
    slug: "manipal-university-jaipur",
    name: "Manipal University Jaipur",
    shortName: "MUJ",
    ownership: "private",
    institutionType: "university",
    website: "https://jaipur.manipal.edu",
    establishedYear: [agg(2011, "Collegedunia", "https://collegedunia.com/university/25829-manipal-university-muj-jaipur/courses-fees")],
    accreditation: [agg("NAAC A+", "MSM Unify", "https://www.msmunify.com/in/college/muj/courses/bca")],
    courses: [
      {
        name: "BCA",
        level: "UG",
        durationYears: 3,
        seats: [agg(210, "Careers360", "https://www.careers360.com/university/manipal-university-jaipur/courses?degree=100", "2026")],
        totalFee: [
          agg(496000, "Careers360", "https://www.careers360.com/university/manipal-university-jaipur/courses?degree=100", "2026"),
          agg(463998, "GetMyUni", "https://getmyuni.com/college/manipal-university-jaipur-courses-fees/bca-pi", "2026", "₹1,54,666 per year × 3"),
        ],
        eligibility: [agg("Class 12 from a recognised board; merit-based admission, no GD/PI for BCA", "Collegedunia", "https://s4.collegedunia.com/university/25829-manipal-university-muj-jaipur/bachelor-of-computer-applications-bca-5105")],
        admissionMode: [agg("Merit (qualifying exam marks)", "Collegedunia", "https://s4.collegedunia.com/university/25829-manipal-university-muj-jaipur/bachelor-of-computer-applications-bca-5105")],
      },
    ],
    hostelAnnual: [agg(80000, "CollegeDekho", "https://collegedekho.com/colleges/manipal-jaipur-fee-structure", "2025", "Double room incl. mess")],
    summary: "Private university in Jaipur offering a 3-year, 6-semester BCA.",
  },
  {
    ...base,
    id: "jecrc-university",
    slug: "jecrc-university",
    name: "JECRC University",
    shortName: "JU",
    ownership: "private",
    institutionType: "university",
    website: "https://www.jecrcuniversity.edu.in",
    courses: [
      {
        name: "BCA",
        level: "UG",
        durationYears: 3,
        specializations: ["Cloud Computing (AWS)", "Cyber Security", "AI & ML (IBM)", "Full Stack Development", "Data Science"],
        totalFee: [
          agg(420000, "GetMyUni", "https://getmyuni.com/college/jecrc-university-jecrcu-jaipur-courses-fees/bca-pi", "2026", "₹1,40,000 per year × 3"),
          agg(310000, "Shiksha", "https://www.shiksha.com/university/jecrc-university-jaipur-42903", "2026", "Lower end of a ₹3.1–5.1 lakh range across specialisations"),
        ],
        annualFee: [agg(150000, "CollegeSearch", "https://www.collegesearch.in/articles/jecrc-university-bca-fees-2025-specializations-industry-tieups-and-total-cost-uni", "2025-26", "Tuition ₹1,02,500 + other fees")],
        admissionMode: [agg("Merit and entrance based", "Shiksha", "https://www.shiksha.com/university/jecrc-university-jaipur-42903")],
      },
    ],
    summary: "Private university in Jaipur with several industry-partnered BCA specialisations, each priced differently.",
  },
  {
    ...base,
    id: "poornima-university",
    slug: "poornima-university",
    name: "Poornima University",
    shortName: "PU",
    ownership: "private",
    institutionType: "university",
    website: "https://www.poornima.edu.in",
    establishedYear: [agg(2012, "Collegedunia", "https://collegedunia.com/university/25837-poornima-university-pu-jaipur")],
    accreditation: [agg("NAAC A+", "Collegedunia", "https://collegedunia.com/university/25837-poornima-university-pu-jaipur")],
    courses: [
      {
        name: "BCA",
        level: "UG",
        durationYears: 3,
        specializations: ["AI & Data Science", "Cloud Technology & DevOps", "Cyber Security", "Game Technology"],
        totalFee: [
          agg(330000, "Careers360", "https://www.careers360.com/university/poornima-university-jaipur/bca-course", "2026"),
          agg(334000, "Collegedunia", "https://collegedunia.com/university/25837-poornima-university-pu-jaipur/courses-fees", "2025"),
        ],
      },
    ],
    placements: {
      scope: "University-wide (all programmes), 2024",
      highestLPA: [agg(30, "Collegedunia", "https://collegedunia.com/university/25837-poornima-university-pu-jaipur", "2024")],
    },
    recruiters: [agg(["Microsoft", "Amazon", "Google", "Wipro", "Deloitte"], "Collegedunia", "https://collegedunia.com/university/25837-poornima-university-pu-jaipur", "2024", "University-wide recruiter list")],
    summary: "Private university with multiple BCA specialisations; placement figures available only at university level.",
  },
  {
    ...base,
    id: "amity-university-jaipur",
    slug: "amity-university-jaipur",
    name: "Amity University Jaipur",
    ownership: "private",
    institutionType: "university",
    website: "https://www.amity.edu/jaipur/",
    establishedYear: [agg(2008, "Collegedunia", "https://collegedunia.com/university/25797-amity-university-jaipur-jaipur")],
    accreditation: [agg("NAAC A+", "Collegedunia", "https://collegedunia.com/university/25797-amity-university-jaipur-jaipur")],
    courses: [
      {
        name: "BCA",
        level: "UG",
        durationYears: 3,
        annualFee: [agg(138000, "CollegeDekho", "https://collegedekho.com/colleges/amity-university-jaipur-bca-dp-132531", "2024")],
        admissionMode: [agg("Direct admission on merit for BCA", "Shiksha", "https://www.shiksha.com/Amity-University-Jaipur-institute-college-listingoverviewtab-35161")],
      },
    ],
    placements: {
      scope: "UG 3-year programmes (median) / all UG (average, highest)",
      medianLPA: [agg(3.5, "Careers360", "https://www.careers360.com/university/amity-university-jaipur?gallery=true", "2024-25")],
      averageLPA: [agg(4.76, "Shiksha", "https://www.shiksha.com/university/amity-university-jaipur-35161/fees", "2025")],
      highestLPA: [agg(22.21, "Shiksha", "https://www.shiksha.com/university/amity-university-jaipur-35161/fees", "2025")],
    },
    summary: "Private university; placement medians are reported for all 3-year UG programmes, not BCA alone.",
  },
  {
    ...base,
    id: "jaipur-national-university",
    slug: "jaipur-national-university",
    name: "Jaipur National University",
    shortName: "JNU Jaipur",
    ownership: "private",
    institutionType: "university",
    website: "https://www.jnujaipur.ac.in",
    establishedYear: [agg(2007, "Collegedunia", "https://s4.collegedunia.com/university/25819-jaipur-national-university-jnu-jaipur/bachelor-of-computer-application-bca-full-time")],
    accreditation: [agg("NAAC A+", "Collegedunia", "https://collegedunia.com/university/25819-jaipur-national-university-jnu-jaipur/bachelor-of-computer-applications-bca-cyber-security-18742")],
    courses: [
      {
        name: "BCA",
        level: "UG",
        durationYears: 3,
        specializations: ["Full Stack Development", "Cyber Security", "AI & ML"],
        totalFee: [
          agg(248000, "Careers360", "https://www.careers360.com/colleges/school-of-computer-and-systems-sciences-jaipur-national-university-jaipur/fees", "2026"),
          agg(235362, "Collegedunia", "https://s4.collegedunia.com/university/25819-jaipur-national-university-jnu-jaipur/bachelor-of-computer-applications-bca-5105", "2025"),
        ],
        minClass12Percent: [agg(48, "CollegeDekho", "https://www.collegedekho.com/colleges/jaipur-national-university-bca-artificial-intelligence-and-machine-learning-cpd-308025", "2026")],
        eligibility: [agg("Class 12 in any stream with at least 48%", "CollegeDekho", "https://www.collegedekho.com/colleges/jaipur-national-university-bca-artificial-intelligence-and-machine-learning-cpd-308025", "2026")],
      },
    ],
    summary: "Private university; BCA offered through the School of Computer and Systems Sciences.",
  },
  {
    ...base,
    id: "st-xaviers-college-jaipur",
    slug: "st-xaviers-college-jaipur",
    name: "St. Xavier's College, Jaipur",
    shortName: "SXC Jaipur",
    ownership: "private",
    institutionType: "affiliated-college",
    affiliation: "University of Rajasthan",
    website: "https://sxcjpr.edu.in",
    establishedYear: [agg(2010, "Collegedunia", "https://collegedunia.com/college/4887-st-xaviers-college-jaipur")],
    accreditation: [agg("NAAC A", "Collegedunia", "https://collegedunia.com/college/4887-st-xaviers-college-jaipur")],
    courses: [
      {
        name: "BCA",
        level: "UG",
        durationYears: 3,
        seats: [agg(120, "Careers360", "https://www.careers360.com/colleges/st-xaviers-college-jaipur/courses/bca-idpg")],
        totalFee: [
          agg(211000, "CollegeSearch", "https://www.collegesearch.in/colleges/st-xaviers-college-jaipur-jaipur/courses-fees/bca-bachelor-of-computer-application-bca-80590", "2025", "₹83,000 + ₹64,000 + ₹64,000"),
          agg(240000, "CollegeSearch", "https://www.collegesearch.in/colleges/st-xaviers-college-jaipur/courses-fees/bca-bachelor-of-computer-application-bca-83687", "2025"),
        ],
      },
    ],
    summary: "Affiliated college under the University of Rajasthan. Placement figures in our sources were inconsistent, so they are not shown.",
  },
  {
    ...base,
    id: "suresh-gyan-vihar-university",
    slug: "suresh-gyan-vihar-university",
    name: "Suresh Gyan Vihar University",
    shortName: "SGVU",
    ownership: "private",
    institutionType: "university",
    website: "https://www.gyanvihar.org",
    establishedYear: [agg(2008, "SelectYourUniversity", "https://www.selectyouruniversity.com/college/suresh-gyan-vihar-university-sgvu-jaipur-cid-25849")],
    courses: [
      {
        name: "BCA",
        level: "UG",
        durationYears: 3,
        specializations: ["Powered by Google", "Full Stack Development", "Gaming & AR"],
        totalFee: [agg(270000, "GetMyUni", "https://getmyuni.com/college/suresh-gyan-vihar-university-sgvu-jaipur-courses-fees/bca-powered-by-google-pi", "2026", "BCA (Powered by Google) variant")],
        minClass12Percent: [agg(50, "GetMyUni", "https://getmyuni.com/college/suresh-gyan-vihar-university-sgvu-jaipur-courses-fees/bca-powered-by-google-pi", "2026")],
        entranceExams: ["SGVUEE (university entrance)"],
      },
    ],
    hostelAnnual: [agg(65000, "CollegeDekho", "https://collegedekho.com/colleges/suresh-gyan-vihar-university-fee-structure", "2025", "Double room ₹40,000 + mess ₹25,000")],
    placements: {
      scope: "BCA (Powered by Google), past years",
      medianLPA: [agg(2.4, "GetMyUni", "https://getmyuni.com/college/suresh-gyan-vihar-university-sgvu-jaipur-courses-fees/bca-powered-by-google-pi", "2026")],
    },
    summary: "Private university with several BCA variants that are priced differently.",
  },
  {
    ...base,
    id: "ss-jain-subodh-pg-college",
    slug: "ss-jain-subodh-pg-college",
    name: "S.S. Jain Subodh PG College",
    shortName: "SSJSPGC",
    ownership: "private",
    institutionType: "affiliated-college",
    affiliation: "University of Rajasthan",
    courses: [
      {
        name: "BCA",
        level: "UG",
        durationYears: 3,
        totalFee: [
          agg(123000, "Collegedunia", "https://collegedunia.com/bca/jaipur-colleges", "2026"),
          agg(87150, "Shiksha", "https://www.shiksha.com/it-software/ranking/top-bca-colleges-in-jaipur/96-2-0-109-0", "2025", "Tuition fee"),
        ],
      },
    ],
    placements: {
      scope: "BCA",
      medianLPA: [agg(3.6, "Shiksha", "https://www.shiksha.com/it-software/ranking/top-bca-colleges-in-jaipur/96-2-0-109-0", "2025")],
    },
    summary: "Affiliated college in Ram Bagh Circle, Jaipur; one of the lower-fee BCA options in our dataset.",
  },
  {
    ...base,
    id: "poddar-international-college",
    slug: "poddar-international-college",
    name: "Poddar International College",
    ownership: "private",
    institutionType: "affiliated-college",
    establishedYear: [agg(2000, "Shiksha", "https://www.shiksha.com/college/poddar-international-college-jaipur-111439/courses/bca-bc")],
    accreditation: [agg("NAAC B++", "Shiksha", "https://www.shiksha.com/college/poddar-international-college-jaipur-111439/courses/bca-bc")],
    courses: [
      {
        name: "BCA",
        level: "UG",
        durationYears: 3,
        totalFee: [agg(210000, "Shiksha", "https://www.shiksha.com/college/poddar-international-college-jaipur-111439/courses/bca-bc", "2025", "Lower end of ₹2.1–2.7 lakh range")],
        minClass12Percent: [agg(48, "Shiksha", "https://www.shiksha.com/college/poddar-international-college-jaipur-111439/courses/bca-bc", "2025")],
      },
    ],
    summary: "Private college listed among the top BCA colleges in Jaipur by Shiksha.",
  },
  {
    ...base,
    id: "kanoria-pg-mahila-mahavidyalaya",
    slug: "kanoria-pg-mahila-mahavidyalaya",
    name: "Kanoria PG Mahila Mahavidyalaya",
    ownership: "private",
    institutionType: "affiliated-college",
    affiliation: "University of Rajasthan",
    womenOnly: true,
    accreditation: [agg("NAAC B++", "Collegedunia", "https://collegedunia.com/computer-applications/uniraj-university-of-rajasthan-affiliated-colleges")],
    courses: [
      {
        name: "BCA",
        level: "UG",
        durationYears: 3,
        totalFee: [agg(105000, "Collegedunia", "https://collegedunia.com/computer-applications/uniraj-university-of-rajasthan-affiliated-colleges", "2025")],
      },
    ],
    placements: {
      scope: "BCA",
      highestLPA: [agg(4.8, "Collegedunia", "https://collegedunia.com/computer-applications/uniraj-university-of-rajasthan-affiliated-colleges", "2025")],
    },
    summary: "Women's college affiliated to the University of Rajasthan.",
  },
];
