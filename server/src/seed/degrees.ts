/**
 * Undergraduate degree programmes for the course finder.
 *
 * `profile` values (1–5) are CollegeCompass EDITORIAL ratings of how much each programme typically
 * emphasises a dimension. They are curriculum characterisations, not statistics, and the UI labels them so.
 * Eligibility and entrance information is general; every college sets its own rules, so the UI always
 * tells students to confirm with the college. No fee figures are given here: fees come only from
 * sourced college records.
 */

export type Stream = "pcm" | "pcb" | "commerce-maths" | "commerce" | "arts";
export type Eligibility = "yes" | "check" | "no";

export interface DegreeProgramme {
  id: string;
  name: string;
  fullName: string;
  durationYears: number;
  durationNote: string;
  summary: string;
  eligibility: Record<Stream, Eligibility>;
  eligibilityNote: string;
  admissionRoutes: string[];
  profile: { math: number; coding: number; theory: number; industry: number; business: number; research: number };
  entranceCompetitiveness: number; // 1–5 editorial
  careerPathIds: string[];
  typicalRoles: string[];
  higherStudies: string[];
  suitsYouIf: string[];
  thinkTwiceIf: string[];
  collegesInCatalogue: boolean;
}

export const STREAM_LABEL: Record<Stream, string> = {
  pcm: "Science with Maths (PCM)",
  pcb: "Science without Maths (PCB)",
  "commerce-maths": "Commerce with Maths",
  commerce: "Commerce without Maths",
  arts: "Arts / Humanities",
};

export const seedDegrees: DegreeProgramme[] = [
  {
    id: "bca",
    name: "BCA",
    fullName: "Bachelor of Computer Applications",
    durationYears: 3,
    durationNote: "3 years; some universities offer a 4-year honours option under NEP 2020.",
    summary: "An applied computing degree focused on programming, software development and IT. Lighter on mathematics than BTech or BSc Computer Science.",
    eligibility: { pcm: "yes", pcb: "check", "commerce-maths": "yes", commerce: "check", arts: "check" },
    eligibilityNote: "Many colleges accept Class 12 from any stream; some require Maths or Computer Science in Class 12. Minimum percentages vary by college.",
    admissionRoutes: ["Merit (Class 12 marks) at most private colleges", "CUET-UG at participating central and state universities", "University-specific entrance tests at some private universities"],
    profile: { math: 2, coding: 4, theory: 2, industry: 4, business: 1, research: 1 },
    entranceCompetitiveness: 1,
    careerPathIds: ["software-developer", "fullstack-developer", "mobile-developer", "data-analyst", "cloud-engineer", "cybersecurity-analyst"],
    typicalRoles: ["Software developer", "Web developer", "Mobile app developer", "IT support / systems", "Data analyst"],
    higherStudies: ["MCA", "MSc Computer Science", "MBA"],
    suitsYouIf: ["You want to start coding early and build projects", "You prefer 3 years over 4", "Maths is not your strongest subject"],
    thinkTwiceIf: ["You specifically want an engineering degree for jobs that ask for BTech/BE", "You want deep theory and research"],
    collegesInCatalogue: true,
  },
  {
    id: "btech-cse",
    name: "BTech CSE",
    fullName: "Bachelor of Technology in Computer Science and Engineering",
    durationYears: 4,
    durationNote: "4 years.",
    summary: "An engineering degree covering computer science in depth: algorithms, systems, hardware basics and engineering maths. The most widely recognised route into software engineering roles.",
    eligibility: { pcm: "yes", pcb: "no", "commerce-maths": "no", commerce: "no", arts: "no" },
    eligibilityNote: "Requires Physics and Mathematics in Class 12 (usually with Chemistry, Computer Science or another subject). Some colleges also allow lateral entry after a diploma.",
    admissionRoutes: ["JEE Main (NITs, IIITs and many state and private colleges)", "JEE Advanced (IITs)", "State engineering entrance exams", "University entrance tests such as those run by some private universities"],
    profile: { math: 5, coding: 5, theory: 4, industry: 4, business: 1, research: 3 },
    entranceCompetitiveness: 4,
    careerPathIds: ["software-developer", "fullstack-developer", "cloud-engineer", "cybersecurity-analyst"],
    typicalRoles: ["Software engineer", "Systems engineer", "Cloud / DevOps engineer", "ML engineer"],
    higherStudies: ["MTech / ME", "MS abroad", "MBA"],
    suitsYouIf: ["You enjoy maths and physics", "You want the broadest set of engineering employers", "You're ready for a 4-year programme and entrance exams"],
    thinkTwiceIf: ["Maths is a struggle for you", "You need to start earning after 3 years"],
    collegesInCatalogue: false,
  },
  {
    id: "bsc-cs",
    name: "BSc Computer Science",
    fullName: "Bachelor of Science in Computer Science",
    durationYears: 3,
    durationNote: "3 years; 4-year honours/research options at many universities under NEP 2020.",
    summary: "A science degree with stronger theory and mathematics than BCA. Good preparation for MSc, research and data roles as well as software jobs.",
    eligibility: { pcm: "yes", pcb: "check", "commerce-maths": "check", commerce: "no", arts: "no" },
    eligibilityNote: "Usually requires Mathematics in Class 12, typically with science subjects. Check each university's subject requirements.",
    admissionRoutes: ["CUET-UG at central and many state universities", "Merit at many affiliated colleges"],
    profile: { math: 4, coding: 4, theory: 4, industry: 3, business: 1, research: 4 },
    entranceCompetitiveness: 2,
    careerPathIds: ["software-developer", "data-analyst", "msc-cs"],
    typicalRoles: ["Software developer", "Data analyst", "Research assistant"],
    higherStudies: ["MSc Computer Science", "MCA", "MSc Data Science"],
    suitsYouIf: ["You like understanding why things work, not just how", "You're considering an MSc or research", "You're comfortable with maths"],
    thinkTwiceIf: ["You want mostly hands-on, job-ready skills from day one"],
    collegesInCatalogue: false,
  },
  {
    id: "bsc-data-science",
    name: "BSc Data Science",
    fullName: "Bachelor of Science in Data Science / Statistics",
    durationYears: 3,
    durationNote: "3 years; 4-year honours at some universities.",
    summary: "Statistics, programming and data analysis. For students who like numbers and want to work with data.",
    eligibility: { pcm: "yes", pcb: "check", "commerce-maths": "yes", commerce: "no", arts: "no" },
    eligibilityNote: "Mathematics in Class 12 is usually required.",
    admissionRoutes: ["CUET-UG at participating universities", "Merit or university tests at private universities"],
    profile: { math: 5, coding: 3, theory: 3, industry: 4, business: 2, research: 3 },
    entranceCompetitiveness: 2,
    careerPathIds: ["data-analyst", "msc-cs"],
    typicalRoles: ["Data analyst", "Business analyst", "Junior data scientist"],
    higherStudies: ["MSc Data Science / Statistics", "MBA (Business Analytics)"],
    suitsYouIf: ["You enjoy statistics and finding patterns", "You like both maths and programming"],
    thinkTwiceIf: ["You dislike maths", "You mainly want to build apps and websites"],
    collegesInCatalogue: false,
  },
  {
    id: "bba",
    name: "BBA",
    fullName: "Bachelor of Business Administration",
    durationYears: 3,
    durationNote: "3 years; 4-year honours at some universities.",
    summary: "A management degree covering marketing, finance, HR and operations. Often a stepping stone to an MBA or a family business.",
    eligibility: { pcm: "yes", pcb: "yes", "commerce-maths": "yes", commerce: "yes", arts: "yes" },
    eligibilityNote: "Usually open to Class 12 from any stream. Some programmes set minimum percentages or run their own tests.",
    admissionRoutes: ["Merit at many colleges", "CUET-UG at participating universities", "University aptitude tests and interviews at some private universities"],
    profile: { math: 2, coding: 1, theory: 2, industry: 4, business: 5, research: 1 },
    entranceCompetitiveness: 2,
    careerPathIds: ["mba"],
    typicalRoles: ["Sales / marketing executive", "Operations associate", "HR associate", "Business development"],
    higherStudies: ["MBA / PGDM"],
    suitsYouIf: ["You enjoy people, sales or organising things", "You may start or join a business", "You plan to do an MBA"],
    thinkTwiceIf: ["You want a technical or coding career"],
    collegesInCatalogue: false,
  },
  {
    id: "bcom",
    name: "BCom",
    fullName: "Bachelor of Commerce",
    durationYears: 3,
    durationNote: "3 years; 4-year honours at some universities.",
    summary: "Accounting, finance, taxation and economics. The common route towards CA, CS, CMA, banking and finance roles.",
    eligibility: { pcm: "check", pcb: "check", "commerce-maths": "yes", commerce: "yes", arts: "check" },
    eligibilityNote: "Commerce in Class 12 is preferred; some universities admit other streams. BCom (Hons) at some universities requires Maths.",
    admissionRoutes: ["Merit at most colleges", "CUET-UG at participating universities"],
    profile: { math: 3, coding: 1, theory: 3, industry: 3, business: 4, research: 2 },
    entranceCompetitiveness: 2,
    careerPathIds: ["mba", "data-analyst"],
    typicalRoles: ["Accountant", "Audit / tax associate", "Banking and finance roles"],
    higherStudies: ["MCom", "MBA", "Professional courses (CA, CS, CMA)"],
    suitsYouIf: ["You like accounts and finance", "You're considering CA, CS or CMA"],
    thinkTwiceIf: ["You want a software career"],
    collegesInCatalogue: false,
  },
  {
    id: "ba-economics",
    name: "BA Economics",
    fullName: "Bachelor of Arts in Economics",
    durationYears: 3,
    durationNote: "3 years; 4-year honours at many universities.",
    summary: "Theory and evidence on how economies, markets and policy work. Strong base for policy, research, civil services and analytics.",
    eligibility: { pcm: "yes", pcb: "yes", "commerce-maths": "yes", commerce: "yes", arts: "yes" },
    eligibilityNote: "Open to most streams; some universities require Mathematics in Class 12 for Economics (Hons).",
    admissionRoutes: ["CUET-UG at central and many state universities", "Merit at many colleges"],
    profile: { math: 3, coding: 1, theory: 5, industry: 2, business: 3, research: 4 },
    entranceCompetitiveness: 2,
    careerPathIds: ["data-analyst", "mba"],
    typicalRoles: ["Research associate", "Policy analyst", "Data / business analyst"],
    higherStudies: ["MA Economics", "MBA", "Civil services preparation"],
    suitsYouIf: ["You enjoy reading, arguing and understanding society", "You're thinking about research, policy or civil services"],
    thinkTwiceIf: ["You want a hands-on technical job straight after graduation"],
    collegesInCatalogue: false,
  },
];
