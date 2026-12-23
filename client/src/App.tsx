import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch, useLocation } from "wouter";
import { useEffect, useState } from "react";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import CloudSandbox from "./pages/CloudSandbox";
import AgenticStudio from "./pages/AgenticStudio";
import AgenticIntegrations from "./pages/AgenticIntegrations";

function Router() {
  return <Switch><Route path="/" component={Home} /><Route path="/cloud" component={CloudSandbox} /><Route path="/agents" component={AgenticStudio} /><Route path="/agents/integrations" component={AgenticIntegrations} /><Route path="/404" component={NotFound} /><Route component={NotFound} /></Switch>;
}

export default function App() {
  return <ErrorBoundary><ThemeProvider defaultTheme="dark"><TooltipProvider><Toaster /><Router /></TooltipProvider></ThemeProvider></ErrorBoundary>;
}
