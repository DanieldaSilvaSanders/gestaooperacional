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
    <header className="bg-[#10213f] text-white border-b border-[#1c325b] sticky top-0 z-50 shadow-md">
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        {/* Brand / Logo */}
        <div className="flex items-center gap-3 cursor-pointer" onClick={() => setLocation("/")}>
          {(() => {
            const customLogo = typeof window !== "undefined" ? localStorage.getItem("app_custom_logo") : null;
            return customLogo ? (
              <img src={customLogo} alt="Logo" className="h-9 w-9 rounded-xl object-cover shadow" />
            ) : (
              <div className="h-9 w-9 rounded-xl bg-[#d9f36a] text-[#10213f] font-black flex items-center justify-center text-sm tracking-tighter shadow">
                GO
              </div>
            );
          })()}
          <div>
            <span className="font-bold tracking-wide text-sm sm:text-base block leading-none">Gestão Operacional</span>
          </div>
        </div>

        {/* Desktop Navigation Tabs */}
        <nav className="hidden xl:flex items-center gap-1 overflow-x-auto py-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = location === item.path;
            return (
              <button
                key={item.path}
                onClick={() => setLocation(item.path)}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                  active
                    ? "bg-[#1456d9] text-white shadow"
                    : "text-[#a0aec0] hover:text-white hover:bg-[#1c325b]"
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
            <div className="hidden sm:flex items-center gap-2 bg-[#1c325b] px-3 py-1.5 rounded-xl border border-[#2a457a]">
              <div className="h-7 w-7 rounded-lg bg-[#1456d9] text-white grid place-items-center text-xs font-bold">
                {(user.name || user.email || "U").charAt(0).toUpperCase()}
              </div>
              <div className="text-left">
                <p className="text-xs font-semibold leading-tight">{user.name || "Usuário"}</p>
                <p className="text-[10px] text-[#8390a7] capitalize">{user.role}</p>
              </div>
            </div>
          )}

          <button
            onClick={() => logout()}
            className="hidden sm:flex items-center gap-1.5 bg-red-500/10 text-red-400 hover:bg-red-500/20 px-3 py-1.5 rounded-xl text-xs font-semibold transition border border-red-500/20"
            title="Sair do sistema"
          >
            <LogOut className="h-3.5 w-3.5" /> Sair
          </button>

          {/* Mobile Menu Button */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="xl:hidden p-2 rounded-xl bg-[#1c325b] text-white hover:bg-[#2a457a] transition"
            title="Menu de navegação"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Menu */}
      {mobileMenuOpen && (
        <div className="xl:hidden bg-[#10213f] border-b border-[#1c325b] px-4 py-4 space-y-2 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="grid grid-cols-2 gap-2 mb-4">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = location === item.path;
              return (
                <button
                  key={item.path}
                  onClick={() => { setLocation(item.path); setMobileMenuOpen(false); }}
                  className={`flex items-center gap-2 p-3 rounded-xl text-xs font-semibold transition text-left ${
                    active
                      ? "bg-[#1456d9] text-white"
                      : "bg-[#1c325b] text-[#cbd5e0] hover:bg-[#2a457a]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
          <div className="pt-3 border-t border-[#1c325b] flex items-center justify-between">
            {user && (
              <span className="text-xs text-[#a0aec0]">
                Logado como <strong className="text-white">{user.name || user.email}</strong> ({user.role})
              </span>
            )}
            <button
              onClick={() => logout()}
              className="flex items-center gap-1.5 bg-red-500/10 text-red-400 px-3 py-1.5 rounded-xl text-xs font-semibold"
            >
              <LogOut className="h-3.5 w-3.5" /> Sair
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
