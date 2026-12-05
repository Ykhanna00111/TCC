import { type ReactNode } from "react";
import { Redirect, Route, Switch } from "wouter";
import AdminAnnouncements from "@/pages/admin-announcements";
import AdminOrganizationEvidence from "@/pages/admin-organization-evidence";
import AdminDashboard from "@/pages/admin-dashboard";
import About from "@/pages/about";
import ApplicationSubmit from "@/pages/application-submit";
import Contact from "@/pages/contact";
import Articles from "@/pages/articles";
import CleanLogin from "@/pages/clean-login";
import ContentDetail from "@/pages/content-detail";
import Content from "@/pages/content";
import CreatorContentStatus from "@/pages/creator-content-status";
import CreateContent from "@/pages/create-content";
import CreateCourse from "@/pages/create-course";
import CreateEvent from "@/pages/create-event";
import CreatorDashboard from "@/pages/creator-dashboard";
import CreatorProfile from "@/pages/creator-profile";
import CourseDetail from "@/pages/course-detail";
import Courses from "@/pages/courses";
import EventDetail from "@/pages/event-detail";
import Events from "@/pages/events";
import EmployerApplications from "@/pages/employer-applications";
import EmployerDashboard from "@/pages/employer-dashboard";
import OpportunityDetail from "@/pages/opportunity-detail";
import OpportunityEditor from "@/pages/opportunity-editor";
import OrganizationMembers from "@/pages/organization-members";
import OrganizationProfile from "@/pages/organization-profile";
import OrganizationPublicProfile from "@/pages/organization-public-profile";
import OrganizationDirectory from "@/pages/organization-directory";
import OrganizationInvitationAcceptance from "@/pages/organization-invitation-acceptance";
import Opportunities from "@/pages/opportunities";
import Landing from "@/pages/landing";
import Login from "@/pages/login";
import MyContent from "@/pages/my-content";
import News from "@/pages/news";
import NotFound from "@/pages/not-found";
import MyApplications from "@/pages/my-applications";
import Privacy from "@/pages/privacy";
import ProfessionalProfileDetail from "@/pages/professional-profile-detail";
import ProfessionalProfile from "@/pages/professional-profile";
import Professionals from "@/pages/professionals";
import Terms from "@/pages/terms";
import TrustAndSafety from "@/pages/trust-and-safety";
import UserDashboard from "@/pages/user-dashboard";
import UserProfile from "@/pages/user-profile";
import PublicLayout from "@/components/PublicLayout";
import WorkspaceLayout from "@/components/WorkspaceLayout";
import { useAuth } from "@/hooks/useAuth";
import { canAccessRoute, getRouteAccess, type RouteAccess } from "@/lib/route-access";
import { getRoleHomePath } from "@shared/auth-routing";

function LoadingAccessState() {
  return (
    <div className="min-h-[40vh] grid place-items-center text-gray-300" role="status" aria-live="polite">
      Checking your session…
    </div>
  );
}

function PublicPage({ children }: { children: ReactNode }) {
  return <PublicLayout>{children}</PublicLayout>;
}

function ProtectedPage({ access, children }: { access: RouteAccess; children: ReactNode }) {
  const { user, isLoading } = useAuth();

  if (isLoading) return <LoadingAccessState />;
  if (!user) return <Redirect to="/login" />;
  if (!canAccessRoute(access, user.role)) {
    return <Redirect to={getRoleHomePath(user.role)} />;
  }

  return <WorkspaceLayout>{children}</WorkspaceLayout>;
}

function AuthenticationPage({ initialMode }: { initialMode: "login" | "register" }) {
  const { user, isLoading } = useAuth();

  if (isLoading) return <LoadingAccessState />;
  if (user) return <Redirect to={getRoleHomePath(user.role)} />;

  return (
    <PublicPage>
      {initialMode === "login"
        ? <Login />
        : <CleanLogin key={initialMode} initialMode={initialMode} />}
    </PublicPage>
  );
}

function WorkspaceRedirect() {
  const { user, isLoading } = useAuth();

  if (isLoading) return <LoadingAccessState />;
  if (!user) return <Redirect to="/login" />;

  return <Redirect to={getRoleHomePath(user.role)} />;
}

export default function App() {
  return (
    <Switch>
      <Route path="/">
        <PublicPage><Landing /></PublicPage>
      </Route>
      <Route path="/login">
        <AuthenticationPage initialMode="login" />
      </Route>
      <Route path="/register">
        <AuthenticationPage initialMode="register" />
      </Route>
      <Route path="/organization-invitations/accept">
        <OrganizationInvitationAcceptance />
      </Route>
      <Route path="/about"><PublicPage><About /></PublicPage></Route>
      <Route path="/trust-and-safety"><PublicPage><TrustAndSafety /></PublicPage></Route>
      <Route path="/contact"><PublicPage><Contact /></PublicPage></Route>
      <Route path="/privacy"><PublicPage><Privacy /></PublicPage></Route>
      <Route path="/terms"><PublicPage><Terms /></PublicPage></Route>
      <Route path="/jobs"><PublicPage><Opportunities /></PublicPage></Route>
      <Route path="/jobs/:id"><PublicPage><OpportunityDetail /></PublicPage></Route>
      <Route path="/courses"><PublicPage><Courses /></PublicPage></Route>
      <Route path="/courses/:id"><PublicPage><CourseDetail /></PublicPage></Route>
      <Route path="/events"><PublicPage><Events /></PublicPage></Route>
      <Route path="/events/:id"><PublicPage><EventDetail /></PublicPage></Route>
      <Route path="/articles"><PublicPage><Articles /></PublicPage></Route>
      <Route path="/news"><PublicPage><News /></PublicPage></Route>
      <Route path="/content"><PublicPage><Content /></PublicPage></Route>
      <Route path="/content/:id"><PublicPage><ContentDetail /></PublicPage></Route>
      <Route path="/professionals"><PublicPage><Professionals /></PublicPage></Route>
      <Route path="/professionals/:userId"><PublicPage><ProfessionalProfileDetail /></PublicPage></Route>
      <Route path="/organizations"><PublicPage><OrganizationDirectory /></PublicPage></Route>
      <Route path="/organizations/:organizationId"><PublicPage><OrganizationPublicProfile /></PublicPage></Route>
      <Route path="/dashboard"><WorkspaceRedirect /></Route>
      <Route path="/dashboard/user"><WorkspaceRedirect /></Route>
      <Route path="/dashboard/creator"><WorkspaceRedirect /></Route>
      <Route path="/dashboard/admin"><WorkspaceRedirect /></Route>
      <Route path="/user-dashboard">
        <ProtectedPage access={getRouteAccess("/user-dashboard")}><UserDashboard /></ProtectedPage>
      </Route>
      <Route path="/profile">
        <ProtectedPage access={getRouteAccess("/profile")}><UserProfile /></ProtectedPage>
      </Route>
      <Route path="/jobs/:id/apply">
        <ProtectedPage access={getRouteAccess("/jobs/1/apply")}><ApplicationSubmit /></ProtectedPage>
      </Route>
      <Route path="/my-applications">
        <ProtectedPage access={getRouteAccess("/my-applications")}><MyApplications /></ProtectedPage>
      </Route>
      <Route path="/employer/dashboard">
        <ProtectedPage access={getRouteAccess("/employer/dashboard")}><EmployerDashboard /></ProtectedPage>
      </Route>
      <Route path="/employer/organizations/:organizationId/profile">
        <ProtectedPage access={getRouteAccess("/employer/organizations/org-1/profile")}><OrganizationProfile /></ProtectedPage>
      </Route>
      <Route path="/employer/organizations/:organizationId/members">
        <ProtectedPage access={getRouteAccess("/employer/organizations/org-1/members")}><OrganizationMembers /></ProtectedPage>
      </Route>
      <Route path="/employer/opportunities/new">
        <ProtectedPage access={getRouteAccess("/employer/opportunities/new")}><OpportunityEditor /></ProtectedPage>
      </Route>
      <Route path="/employer/opportunities/:id/edit">
        <ProtectedPage access={getRouteAccess("/employer/opportunities/1/edit")}><OpportunityEditor /></ProtectedPage>
      </Route>
      <Route path="/employer/opportunities/:id/applications">
        <ProtectedPage access={getRouteAccess("/employer/opportunities/1/applications")}><EmployerApplications /></ProtectedPage>
      </Route>
      <Route path="/professional-profile">
        <ProtectedPage access={getRouteAccess("/professional-profile")}><ProfessionalProfile /></ProtectedPage>
      </Route>
      <Route path="/creator-dashboard">
        <ProtectedPage access={getRouteAccess("/creator-dashboard")}><CreatorDashboard /></ProtectedPage>
      </Route>
      <Route path="/creator-profile">
        <ProtectedPage access={getRouteAccess("/creator-profile")}><CreatorProfile /></ProtectedPage>
      </Route>
      <Route path="/create-job">
        <ProtectedPage access={getRouteAccess("/create-job")}><OpportunityEditor /></ProtectedPage>
      </Route>
      <Route path="/create-course">
        <ProtectedPage access={getRouteAccess("/create-course")}><CreateCourse /></ProtectedPage>
      </Route>
      <Route path="/create-content">
        <ProtectedPage access={getRouteAccess("/create-content")}><CreateContent /></ProtectedPage>
      </Route>
      <Route path="/my-content">
        <ProtectedPage access={getRouteAccess("/my-content")}><MyContent /></ProtectedPage>
      </Route>
      <Route path="/create-event">
        <ProtectedPage access={getRouteAccess("/create-event")}><CreateEvent /></ProtectedPage>
      </Route>
      <Route path="/content-status">
        <ProtectedPage access={getRouteAccess("/content-status")}><CreatorContentStatus /></ProtectedPage>
      </Route>
      <Route path="/admin">
        <ProtectedPage access={getRouteAccess("/admin")}><AdminDashboard /></ProtectedPage>
      </Route>
      <Route path="/admin/announcements">
        <ProtectedPage access={getRouteAccess("/admin/announcements")}><AdminAnnouncements /></ProtectedPage>
      </Route>
      <Route path="/admin/organization-evidence">
        <ProtectedPage access={getRouteAccess("/admin/organization-evidence")}><AdminOrganizationEvidence /></ProtectedPage>
      </Route>
      <Route>
        <PublicPage><NotFound /></PublicPage>
      </Route>
    </Switch>
  );
}
