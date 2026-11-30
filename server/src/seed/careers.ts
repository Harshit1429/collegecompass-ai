import type { CareerPath } from "../types/domain";

const SALARY_NOTE =
  "Salary figures are not shown until they are sourced with location and reporting period. Check the latest campus placement reports or public salary surveys.";

export const seedCareerPaths: CareerPath[] = [
  {
    id: "fullstack-developer",
    title: "Full-stack developer",
    kind: "job",
    track: "fullstack",
    summary: "Builds both the user interface and the server, database and deployment of web applications.",
    requiredSkills: ["html-css", "javascript", "react", "nodejs", "express", "rest-apis", "nosql", "sql-basics", "auth", "git", "deployment", "dsa-basics"],
    entryRoles: ["Junior full-stack developer", "Software engineer trainee", "Web developer intern"],
    responsibilities: ["Build UI components and pages", "Design and implement REST APIs", "Model data and write queries", "Deploy and monitor applications"],
    certifications: [{ name: "Meta Front-End Developer Professional Certificate", provider: "Meta / Coursera", url: "https://www.coursera.org/professional-certificates/meta-front-end-developer" }],
    furtherEducation: ["MCA", "MSc Computer Science"],
    portfolioProjects: ["Task manager with authentication", "E-commerce store with payments sandbox", "Real-time chat application"],
    salaryNote: SALARY_NOTE,
  },
  {
    id: "software-developer",
    title: "Software developer",
    kind: "job",
    summary: "Writes, tests and maintains software; typical entry point through campus and off-campus hiring.",
    requiredSkills: ["oop", "dsa-basics", "dsa-advanced", "dbms", "os", "networks", "git", "aptitude", "interview-prep"],
    entryRoles: ["Graduate engineer trainee", "Associate software engineer", "Programmer analyst trainee"],
    responsibilities: ["Implement features from specifications", "Write and fix tests", "Participate in code reviews"],
    certifications: [],
    furtherEducation: ["MCA", "MSc Computer Science", "MTech (after a BTech/eligible degree)"],
    portfolioProjects: ["Library management system", "Command-line tools", "Open-source contributions"],
    salaryNote: SALARY_NOTE,
  },
  {
    id: "mobile-developer",
    title: "Mobile app developer",
    kind: "job",
    track: "mobile",
    summary: "Builds Android and iOS apps, often with Flutter for both platforms from one codebase.",
    requiredSkills: ["dart", "flutter", "firebase", "rest-apis", "git", "oop", "deployment"],
    entryRoles: ["Flutter developer intern", "Junior Android developer", "Mobile app developer trainee"],
    responsibilities: ["Build app screens and navigation", "Integrate APIs and Firebase", "Publish builds to app stores"],
    certifications: [],
    furtherEducation: ["MCA"],
    portfolioProjects: ["Expense tracker with charts", "Food delivery UI with Firebase", "Habit tracker with notifications"],
    salaryNote: SALARY_NOTE,
  },
  {
    id: "data-analyst",
    title: "Data analyst",
    kind: "job",
    track: "data",
    summary: "Turns raw business data into reports, dashboards and decisions.",
    requiredSkills: ["excel-sheets", "sql-basics", "python-basics", "pandas", "statistics", "data-viz", "power-bi", "communication"],
    entryRoles: ["Data analyst intern", "MIS executive", "Business analyst trainee"],
    responsibilities: ["Clean and combine datasets", "Build dashboards", "Present findings to stakeholders"],
    certifications: [
      { name: "Google Data Analytics Professional Certificate", provider: "Google / Coursera", url: "https://www.coursera.org/professional-certificates/google-data-analytics" },
      { name: "Microsoft Power BI Data Analyst (PL-300)", provider: "Microsoft", url: "https://learn.microsoft.com/en-us/credentials/certifications/data-analyst-associate/" },
    ],
    furtherEducation: ["MSc Data Science", "MBA (Business Analytics)", "MCA"],
    portfolioProjects: ["Sales dashboard from a public dataset", "Exploratory analysis notebook", "SQL case study write-up"],
    salaryNote: SALARY_NOTE,
  },
  {
    id: "cloud-engineer",
    title: "Cloud / DevOps engineer",
    kind: "job",
    track: "cloud",
    summary: "Runs applications reliably on cloud infrastructure and automates delivery.",
    requiredSkills: ["linux-basics", "networks", "cloud-fundamentals", "aws-core", "docker", "ci-cd", "git", "python-basics"],
    entryRoles: ["Cloud support associate", "DevOps intern", "Junior cloud engineer"],
    responsibilities: ["Provision and monitor cloud resources", "Write CI/CD pipelines", "Containerise services"],
    certifications: [
      { name: "AWS Certified Cloud Practitioner", provider: "Amazon Web Services", url: "https://aws.amazon.com/certification/certified-cloud-practitioner/" },
      { name: "Microsoft Azure Fundamentals (AZ-900)", provider: "Microsoft", url: "https://learn.microsoft.com/en-us/credentials/certifications/azure-fundamentals/" },
      { name: "Google Cloud Associate Cloud Engineer", provider: "Google Cloud", url: "https://cloud.google.com/learn/certification/cloud-engineer" },
    ],
    furtherEducation: ["MCA", "MSc Computer Science"],
    portfolioProjects: ["Containerised app with CI/CD", "Static site on cloud storage with CDN", "Infrastructure-as-code lab"],
    salaryNote: SALARY_NOTE,
  },
  {
    id: "cybersecurity-analyst",
    title: "Cybersecurity analyst",
    kind: "job",
    track: "security",
    summary: "Monitors, detects and responds to security threats.",
    requiredSkills: ["networks", "linux-basics", "security-fundamentals", "web-security", "python-basics", "os"],
    entryRoles: ["SOC analyst (L1) trainee", "Security intern", "IT security associate"],
    responsibilities: ["Monitor alerts and logs", "Triage incidents", "Run vulnerability assessments in authorised scope"],
    certifications: [{ name: "CompTIA Security+", provider: "CompTIA", url: "https://www.comptia.org/certifications/security" }],
    furtherEducation: ["MSc Cyber Security", "MCA"],
    portfolioProjects: ["Home lab with SIEM", "Write-ups of legal CTF challenges", "Secure login implementation review"],
    salaryNote: SALARY_NOTE,
  },
  {
    id: "mca",
    title: "MCA (Master of Computer Applications)",
    kind: "higher-education",
    summary: "Two-year postgraduate programme that deepens programming, systems and software engineering after BCA.",
    requiredSkills: ["dsa-basics", "dbms", "os", "networks", "aptitude"],
    entryRoles: ["Software engineer (after MCA)"],
    responsibilities: [],
    certifications: [],
    furtherEducation: ["Entrance routes include NIMCET (for NIT MCA programmes) and CUET-PG; many private universities admit on merit. Confirm each college's current process."],
    portfolioProjects: [],
    salaryNote: SALARY_NOTE,
  },
  {
    id: "msc-cs",
    title: "MSc Computer Science / Data Science",
    kind: "higher-education",
    summary: "Theory-heavier postgraduate route suited to research, data science and teaching paths.",
    requiredSkills: ["dsa-basics", "statistics", "python-basics", "dbms"],
    entryRoles: [],
    responsibilities: [],
    certifications: [],
    furtherEducation: ["Admission is commonly via CUET-PG or university entrance tests; confirm per university."],
    portfolioProjects: [],
    salaryNote: SALARY_NOTE,
  },
  {
    id: "mba",
    title: "MBA (incl. Business Analytics / IT management)",
    kind: "higher-education",
    summary: "Management route for students interested in product, consulting, analytics or entrepreneurship.",
    requiredSkills: ["communication", "aptitude", "excel-sheets"],
    entryRoles: [],
    responsibilities: [],
    certifications: [],
    furtherEducation: ["Entrance exams include CAT, XAT, MAT and CMAT depending on the institute."],
    portfolioProjects: [],
    salaryNote: SALARY_NOTE,
  },
];

export interface ProjectTemplate {
  id: string;
  title: string;
  track: string;
  level: "beginner" | "intermediate" | "advanced";
  summary: string;
  skills: string[];
  features: string[];
  stack: string[];
}

export const seedProjectTemplates: ProjectTemplate[] = [
  { id: "task-manager", title: "Task management app", track: "fullstack", level: "beginner", summary: "CRUD app with lists, due dates and filters.", skills: ["react", "javascript", "html-css"], features: ["Create/edit/delete tasks", "Filters and search", "Local persistence", "Responsive layout"], stack: ["React", "Vite", "Tailwind CSS"] },
  { id: "auth-notes", title: "Notes app with login", track: "fullstack", level: "intermediate", summary: "Your first real backend: users, sessions and a database.", skills: ["express", "nosql", "auth", "rest-apis"], features: ["Sign up / sign in", "Private notes per user", "REST API with validation", "Deployed frontend and backend"], stack: ["React", "Express", "MongoDB or Firestore"] },
  { id: "ecommerce", title: "E-commerce storefront", track: "fullstack", level: "intermediate", summary: "Catalogue, cart, checkout (payment sandbox) and an admin panel.", skills: ["react", "express", "nosql", "auth", "deployment"], features: ["Product catalogue and search", "Cart and checkout flow", "Order history", "Admin product management"], stack: ["React", "Node.js", "Express", "MongoDB", "Razorpay test mode"] },
  { id: "analytics-platform", title: "AI-powered analytics dashboard", track: "fullstack", level: "advanced", summary: "Upload data, get charts and AI-written summaries.", skills: ["react", "express", "rest-apis", "deployment", "system-design-basics"], features: ["CSV upload and parsing", "Interactive charts", "AI summary with usage limits", "Role-based access"], stack: ["React", "Express", "OpenAI API", "PostgreSQL or Firestore"] },
  { id: "expense-tracker-flutter", title: "Expense tracker (Flutter)", track: "mobile", level: "beginner", summary: "Track spending with categories and charts.", skills: ["dart", "flutter"], features: ["Add expenses", "Category charts", "Local storage", "Dark mode"], stack: ["Flutter", "Hive or sqflite"] },
  { id: "firebase-chat", title: "Chat app with Firebase", track: "mobile", level: "intermediate", summary: "Real-time messaging with authentication.", skills: ["flutter", "firebase"], features: ["Phone/Google sign-in", "Real-time messages", "Push notifications", "Image sharing"], stack: ["Flutter", "Firebase Auth", "Cloud Firestore", "FCM"] },
  { id: "sales-dashboard", title: "Sales dashboard", track: "data", level: "beginner", summary: "Clean a public dataset and build a decision-ready dashboard.", skills: ["excel-sheets", "sql-basics", "data-viz"], features: ["Data cleaning log", "KPIs and trends", "Filters by region/product", "Written insights"], stack: ["Excel or Google Sheets", "Power BI or Looker Studio"] },
  { id: "eda-notebook", title: "Exploratory data analysis", track: "data", level: "intermediate", summary: "A documented pandas notebook answering real questions.", skills: ["pandas", "statistics", "data-viz"], features: ["Question-driven analysis", "Visualisations", "Statistical checks", "Conclusions and limitations"], stack: ["Python", "pandas", "matplotlib", "Jupyter"] },
  { id: "cicd-container", title: "Containerised app with CI/CD", track: "cloud", level: "intermediate", summary: "Ship a small API automatically on every push.", skills: ["docker", "ci-cd", "git"], features: ["Dockerfile", "Automated tests", "Pipeline deploy", "Health checks"], stack: ["Docker", "GitHub Actions", "Render or AWS"] },
  { id: "security-lab", title: "Home security lab", track: "security", level: "intermediate", summary: "Set up a legal practice lab and document findings.", skills: ["security-fundamentals", "linux-basics", "networks"], features: ["Isolated VMs", "Log collection", "Documented exercises", "Hardening checklist"], stack: ["VirtualBox", "Linux", "Open-source SIEM"] },
];
