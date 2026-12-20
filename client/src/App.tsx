import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch, useLocation } from "wouter";
import { useEffect } from "react";
import { trpc } from "@/lib/trpc";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import CloudSandbox from "./pages/CloudSandbox";
import ControlCenter from "./pages/ControlCenter";
import CodeEditor from "./pages/CodeEditor";
import Login from "./pages/Login";

function AdminGate({ children }: { children: React.ReactNode }) {
  const [, setLocation] = useLocation();
  const auth = trpc.auth.me.useQuery(undefined, { retry: false, refetchOnWindowFocus: false });
  useEffect(() => {
    if (!auth.isLoading && (!auth.data || auth.data.role !== "admin")) setLocation("/login");
  }, [auth.isLoading, auth.data, setLocation]);
  if (auth.isLoading || !auth.data || auth.data.role !== "admin") {
    return <main style={{ minHeight: "100dvh", background: "#050505", color: "#aaa", display: "grid", placeItems: "center", fontSize: 12, letterSpacing: ".12em" }}>VERIFYING ADMIN SESSION</main>;
  }
  return <>{children}</>;
}

function Router() {
  return (
    <Switch>
      <Route path="/login" component={Login} />
      <Route path="/"><AdminGate><ControlCenter /></AdminGate></Route>
      <Route path="/desktop"><AdminGate><Home /></AdminGate></Route>
      <Route path="/cloud"><AdminGate><CloudSandbox /></AdminGate></Route>
      <Route path="/control"><AdminGate><ControlCenter /></AdminGate></Route>
      <Route path="/ide"><AdminGate><CodeEditor /></AdminGate></Route>
      <Route path="/404" component={NotFound} />
      <Route component={NotFound} />
    </Switch>
  );
}

export default function App() {
  return <ErrorBoundary><ThemeProvider defaultTheme="dark"><TooltipProvider><Toaster /><Router /></TooltipProvider></ThemeProvider></ErrorBoundary>;
}
