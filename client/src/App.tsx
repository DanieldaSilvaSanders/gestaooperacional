import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import { lazy, Suspense, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { useAuth } from "@/_core/hooks/useAuth";
const loadHome = () => import("./pages/Home");
const loadTools = () => import("./pages/Tools");
const loadVehicles = () => import("./pages/Vehicles");
const loadOnCall = () => import("./pages/OnCall");
const loadEPIs = () => import("./pages/EPIs");
const loadAdminUsers = () => import("./pages/AdminUsers");
const loadAdminRequests = () => import("./pages/AdminRequests");
const loadAdminActivity = () => import("./pages/AdminActivity");
const loadVehiclePublicAccess = () => import("./pages/VehiclePublicAccess");
const loadTechnicianRelation = () => import("./pages/TechnicianRelation");
const loadGestorLogin = () => import("./pages/GestorLogin");
const loadTechnicianLogin = () => import("./pages/TechnicianLogin");
const loadTechnicianRequests = () => import("./pages/TechnicianRequests");
const loadSettingsPage = () => import("./pages/SettingsPage");

const Home = lazy(loadHome);
const Tools = lazy(loadTools);
const Vehicles = lazy(loadVehicles);
const OnCall = lazy(loadOnCall);
const EPIs = lazy(loadEPIs);
const AdminUsers = lazy(loadAdminUsers);
const AdminRequests = lazy(loadAdminRequests);
const AdminActivity = lazy(loadAdminActivity);
const VehiclePublicAccess = lazy(loadVehiclePublicAccess);
const TechnicianRelation = lazy(loadTechnicianRelation);
const GestorLogin = lazy(loadGestorLogin);
const TechnicianLogin = lazy(loadTechnicianLogin);
const TechnicianRequests = lazy(loadTechnicianRequests);
const SettingsPage = lazy(loadSettingsPage);

const preloadRouteChunks = () => {
  [loadHome, loadTools, loadVehicles, loadOnCall, loadEPIs, loadTechnicianRelation, loadAdminUsers, loadAdminRequests, loadAdminActivity, loadTechnicianRequests, loadSettingsPage, loadVehiclePublicAccess]
    .forEach((load) => void load());
};

function RoutePreloader() {
  useEffect(() => {
    const preload = () => preloadRouteChunks();
    const idleWindow = window as Window & {
      requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    if (typeof idleWindow.requestIdleCallback === "function") {
      const idleId = idleWindow.requestIdleCallback(preload, { timeout: 1800 });
      return () => idleWindow.cancelIdleCallback?.(idleId);
    }
    const timeoutId = globalThis.setTimeout(preload, 900);
    return () => globalThis.clearTimeout(timeoutId);
  }, []);
  return null;
}

function RouteLoadingFallback() {
  return (
    <div className="min-h-screen bg-[#f5f7fb] text-[#17243c]">
      <div className="h-[68px] border-b border-[#e7ebf2] bg-white" />
      <div className="mx-auto max-w-[1500px] space-y-4 p-6 md:p-10">
        <div className="h-8 w-56 animate-pulse rounded-lg bg-[#e7ebf2]" />
        <div className="h-4 w-80 animate-pulse rounded bg-[#e7ebf2]" />
        <div className="grid gap-4 md:grid-cols-2">
          <div className="h-40 animate-pulse rounded-2xl bg-white shadow-sm" />
          <div className="h-40 animate-pulse rounded-2xl bg-white shadow-sm" />
        </div>
      </div>
    </div>
  );
}

function Router() {
  return (
    <>
      <RoutePreloader />
      <Suspense fallback={<RouteLoadingFallback />}>
      <Switch>
      <Route path={"/gestor/login"} component={GestorLogin} />
      <Route path={"/tecnico/login"} component={TechnicianLogin} />
      <Route path={"/"} component={Home} />
      <Route path={"/minhas-solicitacoes"} component={TechnicianRequests} />
      <Route path={"/ferramentas"} component={Tools} />
      <Route path={"/veiculos"} component={Vehicles} />
      <Route path={"/sobreaviso"} component={OnCall} />
      <Route path={"/epis"} component={EPIs} />
      <Route path={"/tecnicos-relacao"} component={TechnicianRelation} />
      <Route path={"/admin/usuarios"} component={AdminUsers} />
      <Route path={"/admin/solicitacoes"} component={AdminRequests} />
      <Route path={"/admin/atividade"} component={AdminActivity} />
      <Route path={"/admin/configuracoes"} component={SettingsPage} />
      <Route path={"/veiculo/acesso"} component={VehiclePublicAccess} />
      <Route path={"/404"} component={NotFound} />
      <Route component={NotFound} />
      </Switch>
      </Suspense>
    </>
  );
}

// NOTE: About Theme
// - First choose a default theme according to your design style (dark or light bg), than change color palette in index.css
//   to keep consistent foreground/background color across components
// - If you want to make theme switchable, pass `switchable` ThemeProvider and use `useTheme` hook

function FloatingRefreshButton() {
  const utils = trpc.useUtils();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await utils.invalidate();
      toast.success("Dados atualizados com sucesso!", { duration: 1500 });
    } catch {
      toast.error("Erro ao atualizar dados.");
    } finally {
      setTimeout(() => setIsRefreshing(false), 500);
    }
  };

  return (
    <button
      onClick={handleRefresh}
      disabled={isRefreshing}
      className="fixed bottom-5 right-5 z-50 flex items-center gap-1.5 bg-[#10213f] hover:bg-[#159a78] text-white px-3 py-2 rounded-xl shadow-lg border border-white/20 font-medium text-xs transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer"
      title="Atualizar dados instantaneamente"
    >
      <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />
      <span>{isRefreshing ? "Atualizando..." : "Atualizar"}</span>
    </button>
  );
}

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
          <FloatingRefreshButton />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
