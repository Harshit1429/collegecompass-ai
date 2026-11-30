/**
 * Locations and programmes used to plan India-wide discovery campaigns.
 * Cities are major education hubs per state/UT (general knowledge, not a claim about any college).
 * Admins can add any city in a campaign; this list only powers the presets.
 */

export interface StateInfo {
  state: string;
  capital: string;
  cities: string[];
}

export const INDIA: StateInfo[] = [
  { state: "Andhra Pradesh", capital: "Amaravati", cities: ["Visakhapatnam", "Vijayawada", "Guntur", "Tirupati"] },
  { state: "Arunachal Pradesh", capital: "Itanagar", cities: ["Itanagar"] },
  { state: "Assam", capital: "Dispur", cities: ["Guwahati", "Dibrugarh", "Silchar"] },
  { state: "Bihar", capital: "Patna", cities: ["Patna", "Gaya", "Bhagalpur", "Muzaffarpur"] },
  { state: "Chhattisgarh", capital: "Raipur", cities: ["Raipur", "Bhilai", "Bilaspur"] },
  { state: "Goa", capital: "Panaji", cities: ["Panaji", "Margao"] },
  { state: "Gujarat", capital: "Gandhinagar", cities: ["Ahmedabad", "Vadodara", "Surat", "Rajkot", "Gandhinagar"] },
  { state: "Haryana", capital: "Chandigarh", cities: ["Gurugram", "Faridabad", "Kurukshetra", "Hisar", "Sonipat"] },
  { state: "Himachal Pradesh", capital: "Shimla", cities: ["Shimla", "Solan", "Dharamshala"] },
  { state: "Jharkhand", capital: "Ranchi", cities: ["Ranchi", "Jamshedpur", "Dhanbad"] },
  { state: "Karnataka", capital: "Bengaluru", cities: ["Bengaluru", "Mysuru", "Mangaluru", "Hubballi", "Belagavi"] },
  { state: "Kerala", capital: "Thiruvananthapuram", cities: ["Thiruvananthapuram", "Kochi", "Kozhikode", "Thrissur"] },
  { state: "Madhya Pradesh", capital: "Bhopal", cities: ["Bhopal", "Indore", "Gwalior", "Jabalpur"] },
  { state: "Maharashtra", capital: "Mumbai", cities: ["Mumbai", "Pune", "Nagpur", "Nashik", "Aurangabad", "Navi Mumbai"] },
  { state: "Manipur", capital: "Imphal", cities: ["Imphal"] },
  { state: "Meghalaya", capital: "Shillong", cities: ["Shillong"] },
  { state: "Mizoram", capital: "Aizawl", cities: ["Aizawl"] },
  { state: "Nagaland", capital: "Kohima", cities: ["Kohima", "Dimapur"] },
  { state: "Odisha", capital: "Bhubaneswar", cities: ["Bhubaneswar", "Cuttack", "Rourkela"] },
  { state: "Punjab", capital: "Chandigarh", cities: ["Ludhiana", "Amritsar", "Jalandhar", "Patiala", "Mohali"] },
  { state: "Rajasthan", capital: "Jaipur", cities: ["Jaipur", "Jodhpur", "Udaipur", "Kota", "Ajmer", "Bikaner"] },
  { state: "Sikkim", capital: "Gangtok", cities: ["Gangtok"] },
  { state: "Tamil Nadu", capital: "Chennai", cities: ["Chennai", "Coimbatore", "Madurai", "Tiruchirappalli", "Salem"] },
  { state: "Telangana", capital: "Hyderabad", cities: ["Hyderabad", "Warangal"] },
  { state: "Tripura", capital: "Agartala", cities: ["Agartala"] },
  { state: "Uttar Pradesh", capital: "Lucknow", cities: ["Lucknow", "Noida", "Greater Noida", "Kanpur", "Varanasi", "Prayagraj", "Ghaziabad", "Agra"] },
  { state: "Uttarakhand", capital: "Dehradun", cities: ["Dehradun", "Haridwar", "Roorkee"] },
  { state: "West Bengal", capital: "Kolkata", cities: ["Kolkata", "Durgapur", "Siliguri"] },
  { state: "Delhi", capital: "New Delhi", cities: ["New Delhi"] },
  { state: "Chandigarh", capital: "Chandigarh", cities: ["Chandigarh"] },
  { state: "Jammu and Kashmir", capital: "Srinagar", cities: ["Srinagar", "Jammu"] },
  { state: "Puducherry", capital: "Puducherry", cities: ["Puducherry"] },
];

export const METRO_CITIES = ["New Delhi", "Mumbai", "Bengaluru", "Chennai", "Kolkata", "Hyderabad", "Pune", "Ahmedabad"];

/** Programmes CollegeCompass tracks at college level. Names match degree programmes in the course finder. */
export const PROGRAMMES: { name: string; level: "UG" | "PG"; durationYears: number; searchTerm: string; aliases: RegExp }[] = [
  { name: "BCA", level: "UG", durationYears: 3, searchTerm: "BCA", aliases: /\bb\.?\s?c\.?\s?a\b|bachelor of computer application/i },
  { name: "BTech CSE", level: "UG", durationYears: 4, searchTerm: "B.Tech Computer Science", aliases: /b\.?\s?tech|b\.?\s?e\.?\b|bachelor of (technology|engineering)/i },
  { name: "BSc Computer Science", level: "UG", durationYears: 3, searchTerm: "BSc Computer Science", aliases: /b\.?\s?sc.{0,20}(computer|cs\b)/i },
  { name: "BSc Data Science", level: "UG", durationYears: 3, searchTerm: "BSc Data Science", aliases: /b\.?\s?sc.{0,20}(data science|statistics)/i },
  { name: "BBA", level: "UG", durationYears: 3, searchTerm: "BBA", aliases: /\bb\.?\s?b\.?\s?a\b|bachelor of business administration/i },
  { name: "BCom", level: "UG", durationYears: 3, searchTerm: "B.Com", aliases: /\bb\.?\s?com\b|bachelor of commerce/i },
  { name: "BA Economics", level: "UG", durationYears: 3, searchTerm: "BA Economics", aliases: /\bb\.?\s?a\.?\b.{0,20}economics/i },
  { name: "MCA", level: "PG", durationYears: 2, searchTerm: "MCA", aliases: /\bm\.?\s?c\.?\s?a\b|master of computer application/i },
  { name: "MBA", level: "PG", durationYears: 2, searchTerm: "MBA", aliases: /\bm\.?\s?b\.?\s?a\b|pgdm|master of business administration/i },
];
export const PROGRAMME_NAMES = PROGRAMMES.map((p) => p.name) as [string, ...string[]];

export function normaliseProgramme(raw: string | null | undefined): (typeof PROGRAMMES)[number] | null {
  if (!raw) return null;
  return PROGRAMMES.find((p) => p.name.toLowerCase() === raw.toLowerCase()) ?? PROGRAMMES.find((p) => p.aliases.test(raw)) ?? null;
}

/** Domains we never treat as a college's official site (aggregators, social, news, maps). */
export const NON_OFFICIAL_DOMAINS = [
  "shiksha.com", "collegedunia.com", "careers360.com", "collegedekho.com", "getmyuni.com", "collegesearch.in", "jagranjosh.com",
  "indiatoday.in", "timesofindia", "hindustantimes", "ndtv.com", "wikipedia.org", "justdial.com", "sulekha.com", "facebook.com",
  "instagram.com", "linkedin.com", "youtube.com", "twitter.com", "x.com", "quora.com", "reddit.com", "google.com", "maps.app",
  "glassdoor", "ambitionbox.com", "naukri.com", "indeed.com", "selectyouruniversity.com", "msmunify.com", "universitykart.com",
  "zollege.in", "collegebatch.com", "edufever.com", "minglebox.com", "targetstudy.com", "indcareer.com", "kollegeapply.com",
  "leverageedu.com", "aglasem.com", "unacademy.com", "byjus.com", "vedantu.com", "edu.google.com",
];
