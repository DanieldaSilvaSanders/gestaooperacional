import { useAuth } from "@/_core/hooks/useAuth";
import { LayoutDashboard, Wrench, CarFront, CalendarDays, ShieldCheck, UserRound, Users, ClipboardList, Menu, X, LogOut } from "lucide-react";
import { useState } from "react";
import { useLocation } from "wouter";

export function TopNav() {
  const [location, setLocation] = useLocation();
  const { user, logout } = useAuth();
  const isAdmin = user?.role === "admin";
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navItems = [
    { label: "Visão Geral", path: "/", icon: LayoutDashboard },
    { label: "Ferramentas", path: "/ferramentas", icon: Wrench },
    { label: "Veículos", path: "/veiculos", icon: CarFront },
    { label: "Sobreaviso", path: "/sobreaviso", icon: CalendarDays },
    { label: "EPIs", path: "/epis", icon: ShieldCheck },
    { label: "Relação por Técnico", path: "/tecnicos-relacao", icon: UserRound },
    ...(isAdmin ? [
      { label: "Usuários", path: "/admin/usuarios", icon: Users },
      { label: "Solicitações", path: "/admin/solicitacoes", icon: ClipboardList },
    ] : []),
  ];

  return (
    <header className="bg-[#0b1329] text-[#f1f5f9] border-b border-[#1e293b] sticky top-0 z-50 shadow-lg">
      <div className="max-w-[1550px] mx-auto px-4 sm:px-6 h-18 flex items-center justify-between">
        {/* Brand / Logo */}
        <div className="flex items-center gap-3 cursor-pointer py-3" onClick={() => setLocation("/")}>
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#159a78] to-[#107c62] text-white flex items-center justify-center font-bold text-base shadow-md">
            OM
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold tracking-tight text-base sm:text-lg block leading-none text-white">Ops Manager</span>
              <span className="text-[10px] bg-[#159a78]/20 text-[#159a78] px-2 py-0.5 rounded-full font-semibold uppercase">PRO</span>
            </div>
            <span className="text-[11px] text-[#94a3b8] tracking-wide">Gestão Operacional</span>
          </div>
        </div>

        {/* Desktop Navigation Tabs */}
        <nav className="hidden xl:flex items-center gap-1.5 overflow-x-auto py-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = location === item.path;
            return (
              <button
                key={item.path}
                onClick={() => setLocation(item.path)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold transition ${
                  active
                    ? "bg-[#159a78] text-white shadow-md shadow-[#159a78]/20"
                    : "text-[#94a3b8] hover:text-white hover:bg-[#1e293b]"
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* User Profile & Logout / Mobile Toggle */}
        <div className="flex items-center gap-3">
          {user && (
            <div className="hidden sm:flex items-center gap-2.5 bg-[#162238] px-3.5 py-2 rounded-xl border border-[#233554]">
              <div className="h-8 w-8 rounded-lg bg-[#159a78] text-white grid place-items-center text-xs font-bold shadow">
                {(user.name || user.email || "U").charAt(0).toUpperCase()}
              </div>
              <div className="text-left">
                <p className="text-xs font-bold leading-tight text-white">{user.name || "Usuário"}</p>
                <p className="text-[10px] text-[#94a3b8] capitalize">{user.role === 'admin' ? 'Administrador' : 'Técnico'}</p>
              </div>
            </div>
          )}

          <button
            onClick={() => logout()}
            className="hidden sm:flex items-center gap-1.5 bg-red-500/10 text-red-400 hover:bg-red-500/20 px-3 py-2 rounded-xl text-xs font-semibold transition border border-red-500/20"
            title="Sair do sistema"
          >
            <LogOut className="h-3.5 w-3.5" /> Sair
          </button>

          {/* Mobile Menu Button */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="xl:hidden p-2.5 rounded-xl bg-[#162238] text-white hover:bg-[#233554] transition border border-[#233554]"
            title="Menu de navegação"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Menu */}
      {mobileMenuOpen && (
        <div className="xl:hidden bg-[#0b1329] border-b border-[#1e293b] px-4 py-4 space-y-2 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-4">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = location === item.path;
              return (
                <button
                  key={item.path}
                  onClick={() => { setLocation(item.path); setMobileMenuOpen(false); }}
                  className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition text-left ${
                    active
                      ? "bg-[#159a78] text-white shadow"
                      : "text-[#94a3b8] hover:text-white hover:bg-[#1e293b]"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </div>
          {user && (
            <div className="pt-3 border-t border-[#1e293b] flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-8 w-8 rounded-lg bg-[#159a78] text-white grid place-items-center text-xs font-bold">
                  {(user.name || "U").charAt(0).toUpperCase()}
                </div>
                <div>
                  <p className="text-xs font-bold text-white">{user.name}</p>
                  <p className="text-[10px] text-[#94a3b8] capitalize">{user.role}</p>
                </div>
              </div>
              <button
                onClick={() => logout()}
                className="flex items-center gap-1.5 bg-red-500/10 text-red-400 px-3 py-1.5 rounded-xl text-xs font-semibold border border-red-500/20"
              >
                <LogOut className="h-3.5 w-3.5" /> Sair
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
}
