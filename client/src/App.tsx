import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import { lazy, Suspense } from "react";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { useAuth } from "@/_core/hooks/useAuth";
const Home = lazy(() => import("./pages/Home"));
const Tools = lazy(() => import("./pages/Tools"));
const Vehicles = lazy(() => import("./pages/Vehicles"));
const OnCall = lazy(() => import("./pages/OnCall"));
const EPIs = lazy(() => import("./pages/EPIs"));
const AdminUsers = lazy(() => import("./pages/AdminUsers"));
const AdminRequests = lazy(() => import("./pages/AdminRequests"));
const VehiclePublicAccess = lazy(() => import("./pages/VehiclePublicAccess"));
const TechnicianRelation = lazy(() => import("./pages/TechnicianRelation"));
const GestorLogin = lazy(() => import("./pages/GestorLogin"));
const TechnicianLogin = lazy(() => import("./pages/TechnicianLogin"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));

function Router() {
  return (
    <Suspense fallback={<div className="min-h-screen grid place-items-center bg-[#f5f7fb]"><div className="h-8 w-8 animate-spin rounded-full border-4 border-[#dfe6f2] border-t-[#1456d9]" /></div>}>
      <Switch>
      <Route path={"/gestor/login"} component={GestorLogin} />
      <Route path={"/tecnico/login"} component={TechnicianLogin} />
      <Route path={"/"} component={Home} />
      <Route path={"/ferramentas"} component={Tools} />
      <Route path={"/veiculos"} component={Vehicles} />
      <Route path={"/sobreaviso"} component={OnCall} />
      <Route path={"/epis"} component={EPIs} />
      <Route path={"/tecnicos-relacao"} component={TechnicianRelation} />
      <Route path={"/admin/usuarios"} component={AdminUsers} />
      <Route path={"/admin/solicitacoes"} component={AdminRequests} />
      <Route path={"/admin/configuracoes"} component={SettingsPage} />
      <Route path={"/veiculo/acesso"} component={VehiclePublicAccess} />
      <Route path={"/404"} component={NotFound} />
      <Route component={NotFound} />
      </Switch>
    </Suspense>
  );
}

// NOTE: About Theme
// - First choose a default theme according to your design style (dark or light bg), than change color palette in index.css
//   to keep consistent foreground/background color across components
// - If you want to make theme switchable, pass `switchable` ThemeProvider and use `useTheme` hook

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider
        defaultTheme="light"
        // switchable
      >
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
