import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { TopNav } from "@/components/TopNav";
import { MobileAppNav } from "@/components/MobileAppNav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { BarChart3, Bell, CalendarDays, CarFront, ChevronRight, ClipboardCheck, LayoutDashboard, LogOut, Package, Settings2, ShieldCheck, UserRound, Users, Wrench, AlertTriangle } from "lucide-react";
import { useState, useEffect } from "react";
import { useLocation } from "wouter";

export default function Home() {
  const { user, loading } = useAuth();
  const { data: overview } = trpc.dashboard.overview.useQuery(undefined, { enabled: !!user });
  const { data: reqs } = trpc.requests.list.useQuery(undefined, { enabled: !!user });
  const [showNewRequestModal, setShowNewRequestModal] = useState(false);
  const [reqForm, setReqForm] = useState<{ type: "epi" | "maintenance" | "oncall"; reason: string }>({ type: "epi", reason: "" });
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

  if (loading) {
    return (
      <div className="min-h-screen grid place-items-center bg-[#090e17]">
        <div className="h-10 w-10 rounded-full border-4 border-[#1e293b] border-t-[#159a78] animate-spin" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-[#090e17] text-white flex flex-col items-center justify-center p-6 text-center">
        <div className="h-16 w-16 rounded-2xl bg-[#159a78] text-white flex items-center justify-center font-bold text-2xl shadow-lg mb-4">
          OM
        </div>
        <h1 className="text-2xl font-bold tracking-tight">Ops Manager</h1>
        <p className="text-sm text-[#94a3b8] mt-2 max-w-sm">Faça login para gerenciar sua operação técnica com eficiência e precisão.</p>
        <button
          onClick={() => window.location.href = "/api/oauth/callback"}
          className="mt-6 px-6 py-3 rounded-xl bg-[#159a78] text-white font-semibold shadow hover:bg-[#107c62] transition"
        >
          Entrar no sistema
        </button>
      </div>
    );
  }

  const isAdmin = user.role === "admin";
  const hours = currentTime.getHours();
  const greeting = hours >= 18 ? "Boa noite" : hours >= 12 ? "Boa tarde" : "Bom dia";
  const dateStr = currentTime.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const timeStr = currentTime.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const formattedDate = dateStr.charAt(0).toUpperCase() + dateStr.slice(1);

  const stats = [
    { label: "Ferramentas em uso", value: overview?.tools || 7, icon: Wrench, color: "#159a78", bg: "rgba(21, 154, 120, 0.15)", trend: "+12% vs ontem" },
    { label: "Veículos vinculados", value: overview?.vehicles || 3, icon: CarFront, color: "#3b82f6", bg: "rgba(59, 130, 246, 0.15)", trend: "100% ativos" },
    { label: "Manutenções abertas", value: overview?.maintenance || 3, icon: Settings2, color: "#a855f7", bg: "rgba(168, 85, 247, 0.15)", trend: "+1 vs ontem" },
    { label: "Solicitações pendentes", value: (reqs ?? []).filter((r: any) => r.status === "pending" || r.status === "review").length || 5, icon: AlertTriangle, color: "#f59e0b", bg: "rgba(245, 158, 11, 0.15)", trend: "Atenção" },
  ];

  return (
    <div className="min-h-screen bg-[#090e17] text-[#f1f5f9] flex flex-col">
      <TopNav />
      <MobileAppNav />

      <main className="flex-1 max-w-[1550px] w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
        {/* Header Greeting Section */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#0f172a] border border-[#1e293b] p-6 rounded-2xl shadow-sm">
          <div>
            <div className="flex items-center gap-3 text-xs font-medium text-[#94a3b8] mb-1">
              <span className="flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5 text-[#159a78]" /> {formattedDate}</span>
              <span>•</span>
              <span className="text-white font-semibold">{timeStr}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              {greeting}, {user.name?.split(" ")[0] || "Daniel"} 🖐
            </h1>
            <p className="text-xs sm:text-sm text-[#94a3b8] mt-1">
              Aqui está o resumo da sua operação hoje.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={() => setShowNewRequestModal(true)}
              className="px-4 py-2.5 rounded-xl bg-[#159a78] text-white font-semibold text-xs hover:bg-[#107c62] transition shadow-md shadow-[#159a78]/20 flex items-center gap-2"
            >
              <ClipboardCheck className="h-4 w-4" /> Nova Solicitação
            </button>
            <div className="px-3.5 py-2 rounded-xl bg-[#1e293b] text-xs font-semibold text-[#94a3b8] border border-[#2d3748] flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse"></span>
              <span>Hoje</span>
            </div>
          </div>
        </div>

        {/* Banner Card / Operation Overview */}
        <div className="rounded-2xl bg-gradient-to-r from-[#111c31] to-[#0f172a] border border-[#1e293b] p-6 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <div className="h-12 w-12 rounded-2xl bg-[#159a78]/20 border border-[#159a78]/30 flex items-center justify-center text-[#159a78]">
              <LayoutDashboard className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-white">Acompanhe sua operação</h2>
              <p className="text-xs text-[#94a3b8]">Resumo geral da operação e indicadores importantes atualizados em tempo real.</p>
            </div>
          </div>
        </div>

        {/* 4 Stat Cards Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {stats.map((s, idx) => (
            <div key={idx} className="bg-[#0f172a] border border-[#1e293b] rounded-2xl p-5 shadow-sm hover:border-[#2d3748] transition">
              <div className="flex items-start justify-between">
                <div className="h-10 w-10 rounded-xl flex items-center justify-center" style={{ backgroundColor: s.bg, color: s.color }}>
                  <s.icon className="h-5 w-5" />
                </div>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full" style={{ backgroundColor: s.bg, color: s.color }}>
                  {s.trend}
                </span>
              </div>
              <div className="mt-5">
                <p className="text-3xl font-extrabold tracking-tight text-white">{s.value}</p>
                <p className="mt-1 text-xs text-[#94a3b8] font-medium">{s.label}</p>
              </div>
              {/* Sparkline simulation */}
              <div className="mt-4 flex items-end gap-1 h-6">
                {[40, 60, 45, 75, 65, 85, 95].map((h, i) => (
                  <div key={i} className="flex-1 rounded-t" style={{ height: `${h}%`, backgroundColor: s.color, opacity: 0.2 + (i * 0.1) }}></div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Bottom Grid: Recent Activity & Fleet Status */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Recent Activities (Left 7 cols) */}
          <div className="lg:col-span-7 bg-[#0f172a] border border-[#1e293b] rounded-2xl p-6 shadow-sm flex flex-col">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-base font-bold text-white">Atividades recentes</h3>
              <button
                onClick={() => window.location.href = isAdmin ? '/admin/solicitacoes' : '/epis'}
                className="text-xs font-semibold text-[#159a78] hover:underline flex items-center gap-1"
              >
                Ver todas <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-3 flex-1">
              {reqs && reqs.length > 0 ? (
                reqs.slice(0, 5).map((r: any, i: number) => (
                  <div
                    key={r.id || i}
                    onClick={() => window.location.href = isAdmin ? '/admin/solicitacoes' : '/epis'}
                    className="flex items-start gap-3.5 p-3 rounded-xl bg-[#131c31] border border-[#1e293b] hover:border-[#2d3748] cursor-pointer transition"
                  >
                    <div className="h-9 w-9 rounded-lg bg-[#159a78]/20 text-[#159a78] grid place-items-center shrink-0">
                      <Package className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-semibold text-white truncate">
                          Solicitação de {r.type === 'maintenance' ? 'Manutenção' : r.type === 'epi' ? 'EPI' : 'Sobreaviso'}
                        </p>
                        <span className="text-[10px] text-[#94a3b8]">
                          {new Date(r.createdAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#94a3b8] truncate mt-0.5">{r.reason}</p>
                    </div>
                  </div>
                ))
              ) : (
                <div className="py-12 text-center text-[#94a3b8] text-xs">
                  Nenhuma atividade recente registrada.
                </div>
              )}
            </div>
          </div>

          {/* Fleet Status (Right 5 cols) */}
          <div className="lg:col-span-5 bg-[#0f172a] border border-[#1e293b] rounded-2xl p-6 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-5">
                <h3 className="text-base font-bold text-white">Status da frota</h3>
                <button
                  onClick={() => window.location.href = '/veiculos'}
                  className="text-xs font-semibold text-[#159a78] hover:underline"
                >
                  Ver frota
                </button>
              </div>

              {/* Circular progress representation */}
              <div className="flex items-center gap-6 py-4 px-3 bg-[#131c31] rounded-2xl border border-[#1e293b] mb-6">
                <div className="relative h-20 w-20 flex items-center justify-center shrink-0">
                  <svg className="h-full w-full transform -rotate-90" viewBox="0 0 36 36">
                    <path className="text-[#1e293b]" strokeWidth="3.5" stroke="currentColor" fill="none" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" />
                    <path className="text-[#159a78]" strokeDasharray="100, 100" strokeWidth="3.5" strokeLinecap="round" stroke="currentColor" fill="none" d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831" />
                  </svg>
                  <div className="absolute text-center font-bold text-sm text-white">100%</div>
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-white">Frota Operacional</p>
                  <p className="text-xs text-[#94a3b8]">Todos os veículos vinculados estão ativos e em operação normal.</p>
                </div>
              </div>

              {/* Status breakdown table */}
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-[#94a3b8]"><span className="h-2.5 w-2.5 rounded-full bg-emerald-500"></span> Ativos</span>
                  <span className="font-bold text-white">3 (100%)</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-[#94a3b8]"><span className="h-2.5 w-2.5 rounded-full bg-amber-500"></span> Em manutenção</span>
                  <span className="font-bold text-white">0 (0%)</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-[#94a3b8]"><span className="h-2.5 w-2.5 rounded-full bg-rose-500"></span> Inativos</span>
                  <span className="font-bold text-white">0 (0%)</span>
                </div>
              </div>
            </div>

            <div className="mt-6 p-3 rounded-xl bg-[#159a78]/10 border border-[#159a78]/20 flex items-center gap-3">
              <div className="h-7 w-7 rounded-lg bg-[#159a78] text-white grid place-items-center text-xs font-bold">✓</div>
              <div className="text-xs">
                <p className="font-bold text-white">Toda a frota está ativa</p>
                <p className="text-[11px] text-[#94a3b8]">Excelente! Nenhum veículo apresenta pendência crítica.</p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* New Request Modal */}
      <Dialog open={showNewRequestModal} onOpenChange={setShowNewRequestModal}>
        <DialogContent className="sm:max-w-md bg-[#0f172a] border border-[#1e293b] text-white rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-white">Nova solicitação operacional</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div>
              <Label className="text-[#94a3b8]">Tipo de solicitação</Label>
              <Select value={reqForm.type} onValueChange={(v: any) => setReqForm(f => ({ ...f, type: v }))}>
                <SelectTrigger className="mt-1 bg-[#131c31] border-[#1e293b] text-white"><SelectValue /></SelectTrigger>
                <SelectContent className="bg-[#0f172a] border-[#1e293b] text-white">
                  <SelectItem value="epi">Troca de EPI / Equipamento</SelectItem>
                  <SelectItem value="maintenance">Manutenção de Veículo / Ferramenta</SelectItem>
                  <SelectItem value="oncall">Troca de Sobreaviso</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-[#94a3b8]">Motivo / Descrição detalhada</Label>
              <Textarea
                className="mt-1 bg-[#131c31] border-[#1e293b] text-white placeholder:text-[#64748b]"
                placeholder="Descreva o motivo da sua solicitação..."
                rows={4}
                value={reqForm.reason}
                onChange={e => setReqForm(f => ({ ...f, reason: e.target.value }))}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setShowNewRequestModal(false)} className="bg-transparent border-[#1e293b] text-white hover:bg-[#1e293b]">
                Cancelar
              </Button>
              <Button
                disabled={createReqMut.isPending || !reqForm.reason.trim()}
                onClick={() => createReqMut.mutate(reqForm)}
                className="bg-[#159a78] text-white hover:bg-[#107c62]"
              >
                {createReqMut.isPending ? "Enviando..." : "Enviar solicitação"}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
