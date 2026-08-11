import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import { useAuth } from "@/_core/hooks/useAuth";
import Home from "./pages/Home";
import Tools from "./pages/Tools";
import Vehicles from "./pages/Vehicles";
import OnCall from "./pages/OnCall";
import EPIs from "./pages/EPIs";
import AdminUsers from "./pages/AdminUsers";
import AdminRequests from "./pages/AdminRequests";
import VehiclePublicAccess from "./pages/VehiclePublicAccess";
import GestorLogin from "./pages/GestorLogin";

function Router() {
  return (
    <Switch>
      <Route path={"/gestor/login"} component={GestorLogin} />
      <Route path={"/"} component={Home} />
      <Route path={"/ferramentas"} component={Tools} />
      <Route path={"/veiculos"} component={Vehicles} />
      <Route path={"/sobreaviso"} component={OnCall} />
      <Route path={"/epis"} component={EPIs} />
      <Route path={"/admin/usuarios"} component={AdminUsers} />
      <Route path={"/admin/solicitacoes"} component={AdminRequests} />
      <Route path={"/veiculo/acesso"} component={VehiclePublicAccess} />
      <Route path={"/404"} component={NotFound} />
      <Route component={NotFound} />
    </Switch>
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
