import { Switch, Route, useLocation } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useAuth } from "@/hooks/useAuth";
import CleanLogin from "@/pages/clean-login";
import Dashboard from "@/pages/dashboard";
import UserDashboard from "@/pages/user-dashboard";
import CreatorDashboard from "@/pages/creator-dashboard";
import CreateJob from "@/pages/create-job";
import CreateCourse from "@/pages/create-course";
import CreateContentPage from "@/pages/create-content";
import MyContent from "@/pages/my-content";
import CreateEvent from "@/pages/create-event";
import Jobs from "@/pages/jobs";
import Courses from "@/pages/courses";
import Events from "@/pages/events";
import Articles from "@/pages/articles";
import News from "@/pages/news";
import Content from "@/pages/content";
import ContentDetail from "@/pages/content-detail";
import JobDetail from "@/pages/job-detail";
import CourseDetail from "@/pages/course-detail";
import EventDetail from "@/pages/event-detail";
import About from "@/pages/about";
import Privacy from "@/pages/privacy";
import Terms from "@/pages/terms";
import UserProfile from "@/pages/user-profile";
import CreatorProfile from "@/pages/creator-profile";
import NotFound from "@/pages/not-found";
import AdminDashboard from "@/pages/admin-dashboard";
import AdminAnnouncements from "@/pages/admin-announcements";
import CreatorContentStatus from "@/pages/creator-content-status";

function AuthenticatedRouter() {
  const { user } = useAuth();
  const isCreator = (user as any)?.role === 'creator';
  const isAdmin = (user as any)?.role === 'admin';
  
  const HomePage = () => {
    if (isAdmin) return <AdminDashboard />;
    return isCreator ? <CreatorDashboard /> : <UserDashboard />;
  };
  const DashboardPage = () => {
    if (isAdmin) return <AdminDashboard />;
    return isCreator ? <CreatorDashboard /> : <UserDashboard />;
  };
  
  return (
    <Switch>
      <Route path="/" component={HomePage} />
      <Route path="/dashboard" component={DashboardPage} />
      <Route path="/user-dashboard" component={UserDashboard} />
      <Route path="/creator-dashboard" component={CreatorDashboard} />
      <Route path="/jobs" component={Jobs} />
      <Route path="/jobs/:id" component={JobDetail} />
      <Route path="/courses" component={Courses} />
      <Route path="/courses/:id" component={CourseDetail} />
      <Route path="/events" component={Events} />
      <Route path="/events/:id" component={EventDetail} />
      <Route path="/articles" component={Articles} />
      <Route path="/news" component={News} />
      <Route path="/content" component={Content} />
      <Route path="/content/:id" component={ContentDetail} />
      <Route path="/about" component={About} />
      <Route path="/privacy" component={Privacy} />
      <Route path="/terms" component={Terms} />
      <Route path="/create-job" component={CreateJob} />
      <Route path="/create-course" component={CreateCourse} />
      <Route path="/create-content" component={CreateContentPage} />
      <Route path="/my-content" component={MyContent} />
      <Route path="/create-event" component={CreateEvent} />
      <Route path="/content-status" component={CreatorContentStatus} />
      <Route path="/admin" component={AdminDashboard} />
      <Route path="/admin/announcements" component={AdminAnnouncements} />
      <Route path="/profile" component={UserProfile} />
      <Route path="/creator-profile" component={CreatorProfile} />
      <Route component={NotFound} />
    </Switch>
  );
}

const knownRoutes = [
  '/', '/login', '/register', '/dashboard', '/user-dashboard', '/creator-dashboard',
  '/jobs', '/courses', '/events', '/articles', '/news', '/content',
  '/about', '/privacy', '/terms', '/create-job', '/create-course',
  '/create-content', '/my-content', '/create-event', '/content-status',
  '/admin', '/admin/announcements', '/profile', '/creator-profile',
];

const knownDynamicPatterns = [
  /^\/jobs\/\d+$/,
  /^\/courses\/\d+$/,
  /^\/events\/\d+$/,
  /^\/content\/\d+$/,
];

function isKnownRoute(path: string): boolean {
  if (knownRoutes.includes(path)) return true;
  return knownDynamicPatterns.some(pattern => pattern.test(path));
}

function Router() {
  const { isAuthenticated, isLoading } = useAuth();
  const [location] = useLocation();

  const publicRoutes = ['/privacy', '/terms', '/about'];
  const isPublicRoute = publicRoutes.includes(location);

  if (isLoading && !isPublicRoute) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-green-400 text-lg">Loading...</div>
      </div>
    );
  }

  if (isPublicRoute) {
    return (
      <Switch>
        <Route path="/privacy" component={Privacy} />
        <Route path="/terms" component={Terms} />
        <Route path="/about" component={About} />
      </Switch>
    );
  }

  if (!isAuthenticated) {
    if (!isKnownRoute(location)) {
      return <NotFound />;
    }
    return <CleanLogin />;
  }

  return <AuthenticatedRouter />;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
