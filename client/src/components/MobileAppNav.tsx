import { BarChart3, Wrench, CarFront, CalendarDays, ShieldCheck, UserRound, Menu, X, Users } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { AppLogo } from "@/components/AppLogo";
import { isTechnicianRole } from "@shared/userRoles";
import { useLocation } from "wouter";

const modules = [
  { label: "Visão geral", href: "/", icon: BarChart3 },
  { label: "Ferramentas", href: "/ferramentas", icon: Wrench },
  { label: "Veículos", href: "/veiculos", icon: CarFront },
  { label: "Sobreaviso", href: "/sobreaviso", icon: CalendarDays },
  { label: "Checklist de EPI", href: "/epis", icon: ShieldCheck },
  { label: "Relação por Técnico", href: "/tecnicos-relacao", icon: UserRound },
];

export function MobileAppNav() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [, setLocation] = useLocation();

  const navigate = (href: string) => {
    setOpen(false);
    setLocation(href);
  };

  return (
    <div className="fixed inset-x-0 top-0 z-50 w-full max-w-[100vw] lg:hidden">
      <header className="h-[68px] border-b border-[#1c325b] bg-[#10213f] text-white shadow-md">
        <div className="flex h-full items-center justify-between px-4">
          <button onClick={() => navigate("/")} className="flex min-w-0 items-center gap-3 text-left" aria-label="Ir para a visão geral">
            <AppLogo className="h-10 w-10 shrink-0" />
            <span className="truncate font-bold tracking-wide text-base leading-none">Gestão Operacional</span>
          </button>
          <button
            onClick={() => setOpen((value) => !value)}
            aria-label={open ? "Fechar menu de navegação" : "Abrir menu de navegação"}
            aria-expanded={open}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#1c325b] text-white transition hover:bg-[#2a457a]"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {open && (
        <div className="absolute left-0 right-0 top-[68px] max-h-[calc(100vh-68px)] overflow-y-auto border-b border-[#1c325b] bg-[#10213f] p-4 text-white shadow-xl">
          <nav className="space-y-2" aria-label="Navegação principal">
            {isTechnicianRole(user?.role) && (
              <button onClick={() => navigate("/minhas-solicitacoes")} className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-white/80 transition hover:bg-white/10">
                <BarChart3 className="h-5 w-5 shrink-0" />
                <span className="whitespace-nowrap">Minhas solicitações</span>
              </button>
            )}
            {modules.map(({ label, href, icon: Icon }) => (
              <button key={href} onClick={() => navigate(href)} className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-white/80 transition hover:bg-white/10">
                <Icon className="h-5 w-5 shrink-0" />
                <span className="whitespace-nowrap">{label}</span>
              </button>
            ))}
            {user?.role === "admin" && (
              <>
                <button onClick={() => navigate("/admin/usuarios")} className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-white/80 transition hover:bg-white/10">
                  <Users className="h-5 w-5 shrink-0" />
                  <span className="whitespace-nowrap">Usuários e acessos</span>
                </button>
                <button onClick={() => navigate("/admin/solicitacoes")} className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-white/80 transition hover:bg-white/10">
                  <BarChart3 className="h-5 w-5 shrink-0" />
                  <span className="whitespace-nowrap">Revisar solicitações</span>
                </button>
              </>
            )}
          </nav>
        </div>
      )}
    </div>
  );
}
