import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch, useLocation } from "wouter";
import { useEffect, useState } from "react";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import CloudSandbox from "./pages/CloudSandbox";
import ControlCenter from "./pages/ControlCenter";
import CodeEditor from "./pages/CodeEditor";
import Login from "./pages/Login";
import Register from "./pages/Register";
import AccountLogin from "./pages/AccountLogin";
import Account from "./pages/Account";

function AdminGate({ children }: { children: React.ReactNode }) {
  const [, setLocation] = useLocation();
  const [status, setStatus] = useState<"checking" | "allowed" | "denied">("checking");
  useEffect(() => {
    let active = true;
    fetch("/api/admin/me", { credentials: "include", cache: "no-store" })
      .then(response => response.ok ? response.json() : Promise.reject(new Error("Unauthorized")))
      .then(result => { if (active) setStatus(result.authenticated && result.role === "admin" ? "allowed" : "denied"); })
      .catch(() => { if (active) setStatus("denied"); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (status === "denied") setLocation("/login");
  }, [status, setLocation]);
  if (status !== "allowed") {
    return <main style={{ minHeight: "100dvh", background: "#050505", color: "#aaa", display: "grid", placeItems: "center", fontSize: 12, letterSpacing: ".12em" }}>VERIFYING ADMIN SESSION</main>;
  }
  return <>{children}</>;
}

function Router() {
  return (
    <Switch>
      <Route path="/login" component={Login} />
      <Route path="/register" component={Register} />
      <Route path="/account/login" component={AccountLogin} />
      <Route path="/account" component={Account} />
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
