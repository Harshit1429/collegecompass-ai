import { lazy, Suspense, useEffect } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import PublicLayout from "@/layouts/PublicLayout";
import AppLayout from "@/layouts/AppLayout";
import { LoadingRows } from "@/components/ui";
import Landing from "@/pages/public/Landing";
import { ChatWidget } from "@/components/ChatWidget";

const About = lazy(() => import("@/pages/public/About"));
const HowItWorks = lazy(() => import("@/pages/public/HowItWorks"));
const Login = lazy(() => import("@/pages/public/Auth").then((m) => ({ default: m.Login })));
const Register = lazy(() => import("@/pages/public/Auth").then((m) => ({ default: m.Register })));
const Colleges = lazy(() => import("@/pages/colleges/Colleges"));
const CollegeDetail = lazy(() => import("@/pages/colleges/CollegeDetail"));
const Compare = lazy(() => import("@/pages/colleges/Compare"));
const CourseFinder = lazy(() => import("@/pages/colleges/CourseFinder"));
const Courses = lazy(() => import("@/pages/learn/Courses"));
const CourseDetail = lazy(() => import("@/pages/learn/CourseDetail"));

const Onboarding = lazy(() => import("@/pages/app/Onboarding"));
const Dashboard = lazy(() => import("@/pages/app/Dashboard"));
const Journey = lazy(() => import("@/pages/app/Journey"));
const Assistant = lazy(() => import("@/pages/app/Assistant"));
const Admission = lazy(() => import("@/pages/app/Admission"));
const Finance = lazy(() => import("@/pages/app/Finance"));
const Roadmap = lazy(() => import("@/pages/learn/Roadmap"));
const Projects = lazy(() => import("@/pages/learn/Projects"));
const Opportunities = lazy(() => import("@/pages/career/Opportunities"));
const Placement = lazy(() => import("@/pages/career/Placement"));
const Interview = lazy(() => import("@/pages/career/Interview"));
const Career = lazy(() => import("@/pages/career/Career"));
const Profile = lazy(() => import("@/pages/app/Profile"));
const Simple = lazy(() => import("@/pages/app/Simple"));
const Scholarships = lazy(() => import("@/pages/app/Scholarships"));
const AdminOverview = lazy(() => import("@/pages/admin/AdminOverview"));
const AdminScraping = lazy(() => import("@/pages/admin/AdminScraping"));
const AdminVerification = lazy(() => import("@/pages/admin/AdminVerification"));
const AdminColleges = lazy(() => import("@/pages/admin/AdminColleges"));
const AdminCampaigns = lazy(() => import("@/pages/admin/AdminCampaigns"));
const AdminUsers = lazy(() => import("@/pages/admin/AdminUsers"));
const NotFound = lazy(() => import("@/pages/public/NotFound"));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

const Fallback = () => (
  <div className="mx-auto max-w-6xl px-5 py-10">
    <LoadingRows rows={4} />
  </div>
);

export default function App() {
  return (
    <Suspense fallback={<Fallback />}>
      <ScrollToTop />
      <Routes>
        <Route element={<PublicLayout />}>
          <Route index element={<Landing />} />
          <Route path="about" element={<About />} />
          <Route path="how-it-works" element={<HowItWorks />} />
          <Route path="colleges" element={<Colleges />} />
          <Route path="colleges/:slug" element={<CollegeDetail />} />
          <Route path="compare" element={<Compare />} />
          <Route path="course-finder" element={<CourseFinder />} />
          <Route path="courses" element={<Courses />} />
          <Route path="courses/:id" element={<CourseDetail />} />
          <Route path="scholarships" element={<div className="mx-auto max-w-6xl px-5 py-12"><Scholarships /></div>} />
          <Route path="login" element={<Login />} />
          <Route path="register" element={<Register />} />
        </Route>
        <Route path="app" element={<AppLayout />}>
          <Route index element={<Dashboard />} />
          <Route path="onboarding" element={<Onboarding />} />
          <Route path="journey" element={<Journey />} />
          <Route path="assistant" element={<Assistant />} />
          <Route path="colleges" element={<Colleges inApp />} />
          <Route path="colleges/:slug" element={<CollegeDetail inApp />} />
          <Route path="compare" element={<Compare inApp />} />
          <Route path="course-finder" element={<CourseFinder inApp />} />
          <Route path="admission" element={<Admission />} />
          <Route path="finance" element={<Finance />} />
          <Route path="roadmap" element={<Roadmap />} />
          <Route path="courses" element={<Courses inApp />} />
          <Route path="courses/:id" element={<CourseDetail inApp />} />
          <Route path="projects" element={<Projects />} />
          <Route path="opportunities" element={<Opportunities />} />
          <Route path="placement" element={<Placement />} />
          <Route path="interview" element={<Interview />} />
          <Route path="career" element={<Career />} />
          <Route path="profile" element={<Profile />} />
          <Route path="scholarships" element={<Scholarships />} />
          <Route path="notifications" element={<Simple page="notifications" />} />
          <Route path="admin" element={<AdminOverview />} />
          <Route path="admin/scraping" element={<AdminScraping />} />
          <Route path="admin/campaigns" element={<AdminCampaigns />} />
          <Route path="admin/verification" element={<AdminVerification />} />
          <Route path="admin/colleges" element={<AdminColleges />} />
          <Route path="admin/users" element={<AdminUsers />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
      <ChatWidget />
    </Suspense>
  );
}
