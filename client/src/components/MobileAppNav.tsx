import { BarChart3, Wrench, CarFront, CalendarDays, ShieldCheck, UserRound, Menu, X, Users } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";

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

  const navigate = (href: string) => {
    setOpen(false);
    window.location.href = href;
  };

  return (
    <div className="lg:hidden">
      <button onClick={() => setOpen(true)} aria-label="Abrir menu de navegação" aria-expanded={open} className="fixed right-4 top-4 z-40 grid h-10 w-10 place-items-center rounded-xl border border-[#e2e8f0] bg-white text-[#17243c] shadow-sm">
        <Menu className="h-5 w-5" />
      </button>
      {open && <div className="fixed inset-0 z-50 bg-[#10213f] p-6 text-white"><div className="flex items-center justify-between"><div className="flex items-center gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-[#d9f36a] font-black text-[#10213f]">GO</div><span className="font-bold">Gestão Operacional</span></div><button onClick={() => setOpen(false)} aria-label="Fechar menu" className="grid h-10 w-10 place-items-center rounded-xl border border-white/20"><X className="h-5 w-5" /></button></div><nav className="mt-10 space-y-2">{modules.map(({ label, href, icon: Icon }) => <button key={href} onClick={() => navigate(href)} className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-white/80 hover:bg-white/10"><Icon className="h-5 w-5" />{label}</button>)}{user?.role === "admin" && <><button onClick={() => navigate("/admin/usuarios")} className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-white/80 hover:bg-white/10"><Users className="h-5 w-5" />Usuários e acessos</button><button onClick={() => navigate("/admin/solicitacoes")} className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left text-white/80 hover:bg-white/10"><BarChart3 className="h-5 w-5" />Revisar solicitações</button></>}</nav></div>}
    </div>
  );
}
