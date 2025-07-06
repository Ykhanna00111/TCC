import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import Landing from "@/pages/landing";
import Login from "@/pages/login";
import UserDashboard from "@/pages/user-dashboard";
import CreatorDashboard from "@/pages/creator-dashboard";
import CreateJob from "@/pages/create-job";
import CreateCourse from "@/pages/create-course";
import CreateContent from "@/pages/create-content";
import CreateEvent from "@/pages/create-event";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <Switch>
      <Route path="/" component={Landing} />
      <Route path="/login" component={Login} />
      <Route path="/dashboard/user" component={UserDashboard} />
      <Route path="/dashboard/creator" component={CreatorDashboard} />
      <Route path="/create-job" component={CreateJob} />
      <Route path="/create-course" component={CreateCourse} />
      <Route path="/create-content" component={CreateContent} />
      <Route path="/create-event" component={CreateEvent} />
      <Route component={NotFound} />
    </Switch>
  );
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
