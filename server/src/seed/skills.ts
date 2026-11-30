import type { Skill } from "../types/domain";

/**
 * Skill catalog with a prerequisite graph. This is general curriculum knowledge, not a factual claim
 * about any institution. `estimatedHours` are guided-practice estimates used only for timeline maths
 * and are shown to students as estimates.
 */
const s = (
  id: string,
  name: string,
  category: Skill["category"],
  tracks: string[],
  prerequisites: string[],
  recommendedYear: number,
  estimatedHours: number,
  description: string,
): Skill => ({ id, name, category, tracks, prerequisites, recommendedYear, estimatedHours, description });

const ALL = ["fullstack", "mobile", "data", "cloud", "security", "ai-ml"];

export const seedSkills: Skill[] = [
  // Year 1 foundations
  s("comp-fundamentals", "Computer fundamentals", "foundation", ALL, [], 1, 15, "How computers, memory, files and the internet work."),
  s("c-programming", "C programming", "foundation", ALL, [], 1, 50, "Variables, control flow, functions, arrays and pointers."),
  s("cpp", "C++ basics", "foundation", ["fullstack", "security"], ["c-programming"], 1, 40, "C++ syntax, STL containers, references."),
  s("python-basics", "Python basics", "foundation", ["data", "ai-ml", "cloud", "security"], [], 1, 40, "Python syntax, data types, functions, files."),
  s("problem-solving", "Problem solving & logic", "foundation", ALL, [], 1, 30, "Breaking problems into steps, pseudocode, dry runs."),
  s("git", "Git & GitHub", "foundation", ["fullstack", "mobile", "cloud", "data"], [], 1, 12, "Commits, branches, pull requests and a public GitHub profile."),
  s("html-css", "HTML & CSS", "web", ["fullstack", "security"], [], 1, 30, "Semantic HTML, the box model, Flexbox and Grid."),
  s("javascript", "JavaScript fundamentals", "web", ["fullstack"], ["html-css"], 1, 50, "Types, functions, DOM, async/await, modules."),
  s("sql-basics", "SQL & database basics", "foundation", ALL, [], 1, 25, "Tables, SELECT, JOIN, GROUP BY, keys."),
  s("linux-basics", "Linux command line", "foundation", ["cloud", "security", "fullstack"], [], 1, 12, "Shell navigation, permissions, processes."),
  s("communication", "English communication", "soft", ALL, [], 1, 20, "Clear writing, speaking and presenting technical ideas."),
  s("excel-sheets", "Spreadsheets for analysis", "data", ["data"], [], 1, 15, "Formulas, pivot tables and charts."),

  // Year 2 core CS + specialisation
  s("oop", "Object-oriented programming", "core-cs", ALL, [], 2, 30, "Classes, inheritance, polymorphism, SOLID basics."),
  s("dsa-basics", "Data structures & algorithms", "core-cs", ALL, [], 2, 80, "Arrays, linked lists, stacks, queues, trees, sorting, searching, complexity."),
  s("dbms", "DBMS", "core-cs", ALL, ["sql-basics"], 2, 30, "Normalisation, transactions, indexing, ER design."),
  s("os", "Operating systems", "core-cs", ALL, ["comp-fundamentals"], 2, 30, "Processes, threads, scheduling, memory management."),
  s("networks", "Computer networks", "core-cs", ["cloud", "security", "fullstack"], ["comp-fundamentals"], 2, 30, "TCP/IP, HTTP, DNS, routing basics."),
  s("responsive-design", "Responsive UI design", "web", ["fullstack"], ["html-css"], 2, 15, "Mobile-first layouts, accessibility basics."),
  s("typescript", "TypeScript", "web", ["fullstack"], ["javascript"], 2, 20, "Static types for safer JavaScript."),
  s("react", "React", "web", ["fullstack"], ["javascript"], 2, 50, "Components, state, hooks, routing, data fetching."),
  s("nodejs", "Node.js", "web", ["fullstack"], ["javascript"], 2, 35, "Runtime, modules, npm, async I/O."),
  s("express", "Express.js", "web", ["fullstack"], ["nodejs"], 2, 20, "Routing, middleware, error handling."),
  s("rest-apis", "REST API design", "web", ["fullstack", "mobile"], [], 2, 15, "Resources, status codes, validation, pagination."),
  s("nosql", "NoSQL databases (MongoDB / Firestore)", "web", ["fullstack", "mobile"], [], 2, 20, "Document modelling, queries, indexes."),
  s("dart", "Dart", "mobile", ["mobile"], [], 2, 25, "Dart language for Flutter."),
  s("flutter", "Flutter", "mobile", ["mobile"], ["dart"], 2, 60, "Widgets, state management, navigation, platform APIs."),
  s("kotlin", "Kotlin", "mobile", ["mobile"], [], 2, 30, "Kotlin language for Android."),
  s("android", "Android with Jetpack Compose", "mobile", ["mobile"], ["kotlin"], 3, 60, "Compose UI, ViewModel, Room, networking."),
  s("firebase", "Firebase (Auth, Firestore)", "mobile", ["mobile", "fullstack"], [], 2, 15, "Backend-as-a-service for auth and data."),
  s("statistics", "Statistics for data", "data", ["data", "ai-ml"], [], 2, 30, "Distributions, sampling, hypothesis testing."),
  s("pandas", "Python data analysis (pandas)", "data", ["data", "ai-ml"], ["python-basics"], 2, 30, "DataFrames, cleaning, aggregation."),
  s("data-viz", "Data visualisation", "data", ["data"], ["pandas"], 2, 20, "Choosing and building clear charts."),
  s("power-bi", "Power BI / BI dashboards", "data", ["data"], ["excel-sheets"], 3, 20, "Modelling and dashboards for business users."),
  s("cloud-fundamentals", "Cloud fundamentals", "cloud", ["cloud", "fullstack"], ["networks", "linux-basics"], 2, 25, "IaaS/PaaS/SaaS, regions, IAM, pricing models."),
  s("security-fundamentals", "Security fundamentals", "security", ["security"], ["networks", "linux-basics"], 2, 30, "CIA triad, threats, cryptography basics."),

  // Year 3 professional readiness
  s("auth", "Authentication & app security", "web", ["fullstack"], ["express"], 3, 15, "Sessions, JWT, OAuth, hashing, OWASP basics."),
  s("testing", "Automated testing", "web", ["fullstack"], ["javascript"], 3, 15, "Unit, integration and end-to-end tests."),
  s("deployment", "Deployment & hosting", "cloud", ["fullstack", "mobile", "cloud"], ["git"], 3, 12, "Vercel/Render, environment variables, domains."),
  s("nextjs", "Next.js", "web", ["fullstack"], ["react"], 3, 25, "Server rendering, routing and full-stack React."),
  s("docker", "Docker", "cloud", ["cloud", "fullstack"], ["linux-basics"], 3, 20, "Images, containers, compose."),
  s("ci-cd", "CI/CD pipelines", "cloud", ["cloud"], ["git", "docker"], 3, 15, "Automated build, test and deploy."),
  s("aws-core", "AWS core services", "cloud", ["cloud"], ["cloud-fundamentals"], 3, 40, "EC2, S3, IAM, RDS, Lambda."),
  s("web-security", "Web application security", "security", ["security"], ["security-fundamentals", "html-css"], 3, 25, "OWASP Top 10, testing in legal lab environments."),
  s("ml-basics", "Machine learning basics", "data", ["ai-ml", "data"], ["pandas", "statistics"], 3, 60, "Supervised learning, evaluation, scikit-learn."),
  s("dsa-advanced", "Advanced DSA for interviews", "career", ALL, ["dsa-basics"], 3, 80, "Graphs, DP, greedy, pattern-based practice."),
  s("system-design-basics", "System design fundamentals", "career", ["fullstack", "cloud"], ["dbms"], 3, 25, "Scaling, caching, queues, trade-offs."),
  s("aptitude", "Aptitude & reasoning", "career", ALL, [], 3, 40, "Quantitative, logical and verbal ability."),
  s("resume-portfolio", "Resume & portfolio", "career", ALL, ["git"], 3, 10, "One-page resume, project write-ups, GitHub README."),
  s("interview-prep", "Technical interview practice", "career", ALL, ["dsa-basics"], 3, 30, "Mock interviews, explaining trade-offs, HR rounds."),
  s("fullstack-project", "Full-stack capstone project", "web", ["fullstack"], ["react", "express", "nosql", "auth", "deployment"], 3, 60, "A deployed, documented full-stack application."),
];

export const TRACKS: Record<string, { label: string; keywords: string[] }> = {
  fullstack: { label: "Full-stack web development", keywords: ["full stack", "fullstack", "web", "mern", "react", "node", "frontend", "backend", "javascript"] },
  mobile: { label: "Mobile app development", keywords: ["mobile", "flutter", "android", "ios", "app developer", "kotlin", "dart"] },
  data: { label: "Data analytics", keywords: ["data analyst", "analytics", "power bi", "excel", "sql", "business intelligence", "data"] },
  cloud: { label: "Cloud & DevOps", keywords: ["cloud", "devops", "aws", "azure", "gcp", "docker", "kubernetes", "sre"] },
  security: { label: "Cybersecurity", keywords: ["security", "cyber", "ethical hacking", "soc", "penetration", "pentest"] },
  "ai-ml": { label: "AI / Machine learning", keywords: ["machine learning", "ml", "ai", "artificial intelligence", "deep learning", "data scientist"] },
};
