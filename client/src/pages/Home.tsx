import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { MobileAppNav } from "@/components/MobileAppNav";
import { AppLogo } from "@/components/AppLogo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { BarChart3, Bell, CalendarDays, CarFront, ChevronRight, ClipboardCheck, LayoutDashboard, LogOut, Package, Settings, Settings2, ShieldCheck, UserRound, Users, Wrench } from "lucide-react";
import { useState, useEffect } from "react";
import { useLocation } from "wouter";

const modules = [
  { key: "overview", label: "Visão geral", icon: LayoutDashboard, href: "/" },
  { key: "tools", label: "Ferramentas", icon: Wrench, href: "/ferramentas" },
  { key: "vehicles", label: "Veículos", icon: CarFront, href: "/veiculos" },
  { key: "oncall", label: "Sobreaviso", icon: CalendarDays, href: "/sobreaviso" },
  { key: "epi", label: "Checklist de EPI", icon: ShieldCheck, href: "/epis" },
  { key: "technician-relation", label: "Relação por Técnico", icon: UserRound, href: "/tecnicos-relacao" },
];
const actions = [
  { title: "Nova solicitação", description: "Abra um pedido de manutenção, troca de EPI ou sobreaviso.", icon: ClipboardCheck, tone: "amber", action: "new_request" },
  { title: "Atualizar checklist", description: "Registre o estado dos EPIs entregues à equipe.", icon: ShieldCheck, tone: "mint", href: "/epis" },
  { title: "Consultar veículo", description: "Acesse fotos, observações e histórico de manutenção.", icon: CarFront, tone: "blue", href: "/veiculos" },
];

export default function Home() {
  const { user, loading, logout } = useAuth();
  const remoteManagerId = typeof window !== "undefined" ? sessionStorage.getItem("remote_manager_id") : null;
  const remoteManagerName = typeof window !== "undefined" ? sessionStorage.getItem("remote_manager_name") : null;
  const numericRemoteId = remoteManagerId ? Number(remoteManagerId) : undefined;

  const { data: overview } = trpc.dashboard.overview.useQuery(numericRemoteId ? { managerId: numericRemoteId } : undefined, { enabled: !!user });
  const { data: reqsData } = trpc.requests.list.useQuery({ pageSize: 50, ...(numericRemoteId ? { managerId: numericRemoteId } : {}) }, { enabled: !!user });
  const reqs = reqsData?.items ?? [];
  const [, setLocation] = useLocation();
  const [active, setActive] = useState("overview");
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [showNewRequestModal, setShowNewRequestModal] = useState(false);
  const [reqForm, setReqForm] = useState({ type: "epi", reason: "" });
  const [currentTime, setCurrentTime] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  const utils = trpc.useUtils();
  const createReqMut = trpc.requests.create.useMutation({
    onSuccess: () => {
      toast.success("Solicitação enviada com sucesso!");
      setShowNewRequestModal(false);
      setReqForm({ type: "epi", reason: "" });
      utils.requests.list.invalidate();
    },
    onError: (err) => toast.error(err.message || "Erro ao enviar solicitação"),
  });
  const notificationItems = (reqs ?? []).filter((request: any) => request.status === "pending" || request.status === "review").slice(0, 5);
  if (loading) return <div className="min-h-screen grid place-items-center bg-[#f5f7fb]"><div className="h-10 w-10 rounded-full border-4 border-[#dfe6f2] border-t-[#1456d9] animate-spin" /></div>;
  if (!user) return <LoginScreen />;
  const isAdmin = user.role === "admin";
  const stats = [
    { label: "Ferramentas em uso", value: overview?.tools ?? 0, icon: Wrench, color: "#1456d9" },
    { label: "Veículos vinculados", value: overview?.vehicles ?? 0, icon: CarFront, color: "#159a78" },
    { label: "Manutenções abertas", value: overview?.maintenance ?? 0, icon: Settings2, color: "#d38b13" },
    { label: "Solicitações pendentes", value: (reqs ?? []).filter((r: any) => r.status === "pending" || r.status === "review").length, icon: Bell, color: "#c64b68" },
  ];
  return (
    <div className="min-h-screen bg-[#f5f7fb] text-[#17243c] flex flex-col w-full">
      {remoteManagerId && (
        <div className="bg-[#10213f] text-white px-6 py-3.5 flex items-center justify-between border-b border-white/15 shadow-xl w-full z-50 shrink-0">
          <div className="flex items-center gap-3">
            <span className="h-3 w-3 rounded-full bg-[#d9f36a] animate-pulse" />
            <p className="text-xs md:text-sm font-semibold tracking-wide">
              Visão Remota Ativa · Você está visualizando o painel exclusivo do gestor: <span className="text-[#d9f36a] uppercase underline underline-offset-4">{remoteManagerName || `#${remoteManagerId}`}</span> (Dados 100% isolados da sua equipe principal)
            </p>
          </div>
          <Button
            size="sm"
            onClick={() => {
              sessionStorage.removeItem("remote_manager_id");
              sessionStorage.removeItem("remote_manager_name");
              setLocation("/admin/atividade");
            }}
            className="rounded-xl bg-[#d9f36a] hover:bg-[#c6e354] text-[#10213f] text-xs font-bold px-4 py-2 shadow-sm"
          >
            Sair da visão remota
          </Button>
        </div>
      )}

  return (
    <div className="min-h-screen bg-[#f5f7fb] text-[#17243c] flex flex-col w-full">
      {remoteManagerId && (
        <div className="bg-[#10213f] text-white px-6 py-3.5 flex items-center justify-between border-b border-white/15 shadow-xl w-full z-50 shrink-0">
          <div className="flex items-center gap-3">
            <span className="h-3 w-3 rounded-full bg-[#d9f36a] animate-pulse" />
            <p className="text-xs md:text-sm font-semibold tracking-wide">
              Visão Remota Ativa · Você está visualizando o painel exclusivo do gestor: <span className="text-[#d9f36a] uppercase underline underline-offset-4">{remoteManagerName || `#${remoteManagerId}`}</span> (Dados 100% isolados da sua equipe principal)
            </p>
          </div>
          <Button
            size="sm"
            onClick={() => {
              sessionStorage.removeItem("remote_manager_id");
              sessionStorage.removeItem("remote_manager_name");
              setLocation("/admin/atividade");
            }}
            className="rounded-xl bg-[#d9f36a] hover:bg-[#c6e354] text-[#10213f] text-xs font-bold px-4 py-2 shadow-sm"
          >
            Sair da visão remota
          </Button>
        </div>
      )}

      <div className="flex flex-1 w-full min-w-0">
        <MobileAppNav />
        <aside className="hidden lg:flex w-[250px] bg-[#10213f] text-white flex-col px-5 py-7 shrink-0">
          <div className="mb-12 flex items-center gap-3 px-2">
            <AppLogo className="h-10 w-10 shrink-0" />
            <span className="font-bold tracking-tight text-sm">Gestão Operacional</span>
          </div>
          <p className="px-3 text-[10px] font-bold tracking-[.2em] text-white/40 uppercase mb-3">Espaço de trabalho</p>
          <nav className="space-y-1">{modules.map(item => <button key={item.key} onClick={() => { if(item.href && item.href !== "#") { setLocation(item.href); } else { setActive(item.key); } }} className={`w-full flex items-center gap-3 rounded-xl px-3 py-3 text-sm transition ${active===item.key ? "bg-white/12 text-white" : "text-white/60 hover:bg-white/7 hover:text-white"}`}><item.icon className="h-[18px] w-[18px]"/><span className="min-w-0 whitespace-nowrap">{item.label}</span>{active===item.key && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-[#d9f36a]"/>}</button>)}</nav>
          {isAdmin && <><p className="px-3 text-[10px] font-bold tracking-[.2em] text-white/40 uppercase mt-9 mb-3">Gestão</p><button onClick={() => setLocation('/admin/usuarios')} className="w-full flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-white/60 hover:bg-white/7 hover:text-white"><Users className="h-[18px] w-[18px]"/>Usuários e acessos</button><button onClick={() => setLocation('/admin/solicitacoes')} className="w-full flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-white/60 hover:bg-white/7 hover:text-white"><BarChart3 className="h-[18px] w-[18px]"/>Revisar solicitações</button><button onClick={() => setLocation('/admin/configuracoes')} className="w-full flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-white/60 hover:bg-white/7 hover:text-white"><Settings className="h-[18px] w-[18px]"/>Configurações</button></>}
          <div className="mt-auto rounded-2xl bg-white/7 p-4"><div className="flex items-center gap-2 mb-3"><div className="h-8 w-8 rounded-full bg-[#d9f36a] text-[#10213f] grid place-items-center font-bold text-xs">{user.name?.slice(0,2).toUpperCase() || "GE"}</div><div className="min-w-0"><p className="text-xs font-semibold truncate">{user.name || "Gestor"}</p><p className="text-[10px] text-white/45">{isAdmin ? "Gestor" : "Técnico"}</p></div></div><button onClick={() => logout()} className="text-xs text-white/50 hover:text-white flex items-center gap-2"><LogOut className="h-3.5 w-3.5"/>Sair da conta</button></div>
        </aside>
        <main className="min-w-0 w-full flex-1 pt-[68px] lg:pt-0"><header className="h-[78px] bg-white border-b border-[#e7ebf2] flex items-center justify-between px-6 md:px-10"><div className="flex items-center gap-4"><div>
          {(() => {
            const hours = currentTime.getHours();
            const greeting = (hours >= 19 || hours < 5) ? "Boa noite" : hours >= 12 ? "Boa tarde" : "Bom dia";
            const dateStr = currentTime.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
            const timeStr = currentTime.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
            const formattedDate = dateStr.charAt(0).toUpperCase() + dateStr.slice(1);
            return (
              <>
                <p className="text-xs font-medium text-[#8390a7]">{formattedDate} • <span className="font-semibold text-[#17243c]">{timeStr}</span></p>
                <h1 className="text-xl font-bold tracking-tight">{greeting}, {user.name?.split(" ")[0] || "gestor"} <span className="text-[#d38b13]">•</span></h1>
              </>
            );
          })()}
        </div></div><div className="flex items-center gap-4"><div className="relative"><button onClick={() => setNotificationOpen(open => !open)} aria-label="Abrir notificações" aria-expanded={notificationOpen} className="relative h-10 w-10 rounded-xl border border-[#e7ebf2] grid place-items-center hover:bg-[#f5f7fb]"><Bell className="h-4 w-4 text-[#60708d]"/>{notificationItems.length > 0 && <span className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#c64b68]"/>}</button>{notificationOpen && <div className="absolute right-0 top-12 z-50 w-80 rounded-2xl border border-[#e7ebf2] bg-white p-3 shadow-xl"><div className="flex items-center justify-between px-2 pb-2"><p className="text-sm font-semibold">Notificações</p><span className="text-[10px] text-[#8390a7]">{notificationItems.length} pendente(s)</span></div>{notificationItems.length === 0 ? <p className="px-2 py-4 text-xs text-[#8390a7]">Você está em dia com as notificações.</p> : <div className="space-y-1">{notificationItems.map((request: any) => <button key={request.id} onClick={() => { setNotificationOpen(false); if (isAdmin) setLocation("/admin/solicitacoes"); }} className="w-full rounded-xl p-2 text-left hover:bg-[#f5f7fb]"><p className="text-xs font-semibold text-[#17243c]">{request.type === "tool" ? "Ferramenta" : request.type === "epi" ? "EPI" : request.type === "maintenance" ? "Manutenção" : request.type === "oncall" ? "Sobreaviso" : "Solicitação"} · {request.status === "pending" ? "Pendente" : "Em análise"}</p><p className="mt-1 line-clamp-2 text-[11px] text-[#8390a7]">{request.reason}</p></button>)}</div>}{isAdmin && <button onClick={() => { setNotificationOpen(false); setLocation("/admin/solicitacoes"); }} className="mt-2 w-full rounded-xl bg-[#10213f] px-3 py-2 text-xs font-semibold text-white">Abrir central</button>}</div>}</div><div className="h-9 w-9 rounded-full bg-[#dfe9ff] text-[#1456d9] grid place-items-center text-xs font-bold">{user.name?.slice(0,2).toUpperCase() || "GO"}</div></div></header>

          {active !== "overview" && <ModulePanel active={active} isAdmin={isAdmin} />}
      <div className="mx-auto w-full max-w-[1500px] min-w-0 p-4 sm:p-6 md:p-10"><div className="flex items-end justify-between mb-7"><div><p className="text-sm font-semibold text-[#1456d9] mb-1">PAINEL OPERACIONAL</p><h2 className="text-3xl font-bold tracking-[-.03em]">Acompanhe sua operação</h2><p className="mt-2 text-sm text-[#8390a7]">Tudo o que sua equipe precisa, organizado em um só lugar.</p></div>{isAdmin && <Button onClick={() => setLocation('/admin/usuarios')} className="hidden sm:flex rounded-xl bg-[#d9f36a] hover:bg-[#c6e354] text-[#10213f] gap-2"><Users className="h-4 w-4"/>Gerenciar equipe</Button>}</div>
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-4 mb-8">{stats.map(s => <Card key={s.label} className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl"><CardContent className="p-5"><div className="flex items-start justify-between"><div className="h-10 w-10 rounded-xl grid place-items-center" style={{backgroundColor:`${s.color}14`,color:s.color}}><s.icon className="h-5 w-5"/></div></div><p className="mt-5 text-3xl font-bold tracking-tight">{s.value}</p><p className="mt-1 text-xs text-[#8390a7]">{s.label}</p></CardContent></Card>)}</div>
        <div className="grid xl:grid-cols-[1.35fr_.65fr] gap-6"><section><div className="flex items-center justify-between mb-4"><h3 className="font-bold text-lg">Acessos rápidos</h3><button onClick={() => setLocation('/ferramentas')} className="text-xs font-semibold text-[#1456d9] flex items-center gap-1 hover:underline">Ver módulos <ChevronRight className="h-3 w-3"/></button></div><div className="grid md:grid-cols-3 gap-4">{actions.map(a => <button key={a.title} onClick={() => { if (a.action === "new_request") { setShowNewRequestModal(true); } else { setLocation(a.href!); } }} className="text-left rounded-2xl bg-white p-5 border border-[#e7ebf2] hover:-translate-y-1 hover:shadow-lg transition"><div className={`h-10 w-10 rounded-xl grid place-items-center mb-7 ${a.tone === 'amber' ? 'bg-amber-50 text-amber-600' : a.tone === 'mint' ? 'bg-[#159a78]/10 text-[#159a78]' : 'bg-[#1456d9]/10 text-[#1456d9]'}`}><a.icon className="h-5 w-5"/></div><p className="font-semibold text-sm">{a.title}</p><p className="text-xs text-[#8390a7] mt-2 leading-relaxed">{a.description}</p><span className="mt-4 inline-flex text-xs font-semibold text-[#1456d9]">Acessar <ChevronRight className="h-3.5 w-3.5 ml-1"/></span></button>)}</div></section><Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl"><CardHeader className="pb-2"><CardTitle className="text-base flex items-center justify-between">Atividade recente <Badge variant="secondary" className="rounded-full text-[10px]">Ao vivo</Badge></CardTitle></CardHeader><CardContent className="space-y-3">{reqs && reqs.length > 0 ? reqs.slice(0, 4).map((r: any, i: number) => <div key={r.id || i} onClick={() => setLocation(isAdmin ? '/admin/solicitacoes' : '/epis')} className="flex gap-3 items-start p-2 rounded-xl hover:bg-[#f5f7fb] cursor-pointer transition"><div className="h-8 w-8 rounded-lg grid place-items-center bg-[#1456d9]/10 text-[#1456d9] shrink-0"><Package className="h-4 w-4"/></div><div className="min-w-0 flex-1"><p className="text-xs font-semibold truncate">Solicitação de {r.type === 'tool' ? 'ferramenta' : r.type === 'epi' ? 'EPI' : r.type === 'maintenance' ? 'manutenção' : r.type === 'oncall' ? 'sobreaviso' : 'item'}</p><p className="text-[11px] text-[#8390a7] truncate mt-0.5">{r.reason}</p><p className="text-[10px] text-[#9aa6b9] mt-1">{new Date(r.createdAt).toLocaleString('pt-BR')}</p></div></div>) : <p className="text-xs text-[#8390a7] py-6 text-center">Nenhuma atividade recente registrada.</p>}</CardContent></Card></div>
        {isAdmin && <div className="mt-8 rounded-2xl bg-[#10213f] text-white p-6 md:p-7 flex flex-col md:flex-row md:items-center justify-between gap-5"><div><p className="text-[10px] uppercase tracking-[.2em] text-[#d9f36a] font-bold">Central do gestor</p><h3 className="text-xl font-bold mt-2">{(reqs ?? []).filter((r: any) => r.status === "pending" || r.status === "review").length} solicitações aguardam sua análise</h3><p className="text-sm text-white/55 mt-1">Mantenha os fluxos da equipe em dia e responda aos técnicos.</p></div><Button onClick={() => setLocation('/admin/solicitacoes')} className="rounded-xl bg-[#d9f36a] text-[#10213f] hover:bg-[#c6e354] font-bold">Revisar solicitações <ChevronRight className="h-4 w-4 ml-1"/></Button></div>}
      </div></main>

      <Dialog open={showNewRequestModal} onOpenChange={setShowNewRequestModal}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader><DialogTitle>Nova solicitação operacional</DialogTitle></DialogHeader>
          <div className="space-y-4 mt-2">
            <div>
              <Label>Tipo de solicitação</Label>
              <Select value={reqForm.type} onValueChange={v => setReqForm(f => ({ ...f, type: v }))}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="epi">Troca de EPI / Equipamento</SelectItem>
                  <SelectItem value="maintenance">Manutenção de Veículo / Ferramenta</SelectItem>
                  <SelectItem value="oncall">Troca de Sobreaviso</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Motivo / Descrição detalhada</Label>
              <Textarea
                className="mt-1"
                placeholder="Descreva o motivo da sua solicitação..."
                rows={4}
                value={reqForm.reason}
                onChange={e => setReqForm(f => ({ ...f, reason: e.target.value }))}
              />
            </div>
            <Button
              onClick={() => createReqMut.mutate({ type: reqForm.type as any, reason: reqForm.reason })}
              disabled={!reqForm.reason.trim() || createReqMut.isPending}
              className="w-full rounded-xl bg-[#1456d9] hover:bg-[#0f45b0] text-white font-semibold"
            >
              {createReqMut.isPending ? "Enviando..." : "Enviar solicitação"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
        </div>
      </div>
    </div>
  );
}

function ModulePanel({ active, isAdmin }: { active: string; isAdmin: boolean }) {
  const [, setLocation] = useLocation();
  const content: Record<string, { title: string; eyebrow: string; body: string; rows: string[]; href: string }> = {
    tools: { eyebrow: "INVENTÁRIO", title: "Ferramentas da equipe", body: "Acompanhe itens vinculados, condição e observações públicas. Notas privadas permanecem exclusivas do gestor.", rows: ["Furadeira de impacto • Em uso", "Multímetro digital • Revisão em dia", "Kit de chaves • Em uso"], href: "/ferramentas" },
    vehicles: { eyebrow: "FROTA", title: "Veículos e responsáveis", body: "Consulte vínculo, fotos, observações compartilhadas e histórico de manutenção.", rows: ["Fiat Strada • ABC-1D23 • Ativo", "Renault Master • DEF-4G56 • Ativo", "Abrir link de acesso do responsável"], href: "/veiculos" },
    oncall: { eyebrow: "ESCALA", title: "Tabela de sobreaviso", body: "Visualize a escala e encaminhe pedidos de troca com data, motivo e técnico substituto.", rows: ["10 ago • Carlos Mendes • Sobreaviso", "11 ago • Fernanda Lima • Sobreaviso", "Solicitar troca de dia"], href: "/sobreaviso" },
    epi: { eyebrow: "CONFORMIDADE", title: "Checklist de EPI", body: "Registre o estado de cada equipamento e solicite trocas com motivo e fotos.", rows: ["Capacete • Em boas condições", "Óculos de proteção • Em uso", "Luva isolante • Verificar troca"], href: "/epis" }
  };
  const item = content[active];
  return (
    <div className="mx-6 md:mx-10 mt-6 rounded-2xl bg-[#10213f] text-white p-6 md:p-8 max-w-[1500px] shadow-xl">
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-6">
        <div className="max-w-xl">
          <p className="text-[10px] tracking-[.2em] uppercase text-[#d9f36a] font-bold">{item.eyebrow}</p>
          <h2 className="text-2xl font-bold mt-2">{item.title}</h2>
          <p className="text-sm text-white/60 mt-3 leading-relaxed">{item.body}</p>
        </div>
        {isAdmin && <Badge className="w-fit bg-[#d9f36a] text-[#10213f] hover:bg-[#d9f36a]">Visão do gestor</Badge>}
      </div>
      <div className="grid md:grid-cols-3 gap-3 mt-7">
        {item.rows.map((row) => (
          <button key={row} onClick={() => setLocation(item.href)} className="text-left rounded-xl bg-white/8 border border-white/10 p-4 hover:bg-white/12 transition">
            <p className="text-sm font-semibold">{row}</p>
            <p className="text-[11px] text-white/40 mt-2">Acessar módulo <ChevronRight className="inline h-3 w-3" /></p>
          </button>
        ))}
      </div>
    </div>
  );
}

function LoginScreen() {
  const [, setLocation] = useLocation();
  return (
    <div className="min-h-screen bg-[#10213f] grid lg:grid-cols-2 text-white">
      <div className="hidden lg:flex flex-col justify-between p-14 xl:p-20 bg-[radial-gradient(circle_at_20%_20%,#234a83,transparent_40%),#10213f]">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 rounded-xl bg-[#d9f36a] text-[#10213f] grid place-items-center font-black">GO</div>
          <span className="font-bold">Gestão Operacional</span>
        </div>
        <div>
          <p className="text-[#d9f36a] text-sm font-bold tracking-[.2em] uppercase mb-5">Tecnologia para sua rotina</p>
          <h1 className="text-5xl xl:text-6xl font-bold tracking-[-.05em] leading-[1.04] max-w-lg">Operação clara.<br /><span className="text-white/45">Equipe alinhada.</span></h1>
          <p className="mt-7 text-white/55 max-w-md leading-relaxed">Centralize ferramentas, veículos, EPIs e escalas em uma experiência simples para o seu setor.</p>
        </div>
        <p className="text-xs text-white/35">Ambiente interno • Acesso seguro</p>
      </div>
      <div className="grid place-items-center p-8">
        <div className="w-full max-w-md">
          <div className="lg:hidden flex items-center gap-3 mb-16">
            <div className="h-10 w-10 rounded-xl bg-[#d9f36a] text-[#10213f] grid place-items-center font-black">GO</div>
            <span className="font-bold">Gestão Operacional</span>
          </div>
          <p className="text-[#d9f36a] text-xs font-bold tracking-[.2em] uppercase">Acesso ao sistema</p>
          <h2 className="text-4xl font-bold tracking-tight mt-3">Bem-vindo de volta.</h2>
          <p className="mt-3 text-white/55 leading-relaxed">Entre com sua conta corporativa para continuar.</p>
          <Button onClick={() => setLocation('/tecnico/login')} className="mt-9 w-full h-12 rounded-xl bg-[#d9f36a] text-[#10213f] hover:bg-[#c6e354] font-bold">Acesso do Técnico <ChevronRight className="h-4 w-4 ml-2" /></Button>
          <Button onClick={() => setLocation('/gestor/login')} variant="outline" className="mt-3 w-full h-12 rounded-xl border-white/20 text-white hover:bg-white/10">Acesso do Gestor <ShieldCheck className="h-4 w-4 ml-2" /></Button>
          <p className="text-center text-xs text-white/35 mt-7">Seu acesso é gerenciado pelo gestor do setor.</p>
        </div>
      </div>
    </div>
  );
}
