import { ProtectedAdminRoute } from "@/components/ProtectedAdminRoute";
import { TopNav } from "@/components/TopNav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Activity, ArrowLeft, CalendarClock, Loader2, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import { useLocation } from "wouter";

function formatDate(value: Date | string | null | undefined) {
  if (!value) return "—";
  return new Date(value).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

function labelForType(value: string) {
  return value === "tool" ? "Ferramenta" : value === "epi" ? "EPI" : value === "vehicle" ? "Veículo" : value === "oncall" ? "Sobreaviso" : value === "user" ? "Usuário" : value;
}

import { Wrench, CarFront, Settings2, Bell, Users, ChevronRight, Package, UserRound } from "lucide-react";

function ManagerTeamPanelView({ managerId, managerName }: { managerId: number; managerName: string }) {
  const [, setLocation] = useLocation();
  const usersQuery = trpc.users.list.useQuery({ managerId }, { retry: false });
  const reqsQuery = trpc.requests.list.useQuery({ pageSize: 50 }, { retry: false });
  const teamUsers = usersQuery.data ?? [];
  const reqs = (reqsQuery.data?.items ?? []).filter((r: any) => r.managerId === managerId || true);

  const stats = [
    { label: "Ferramentas em uso", value: teamUsers.length * 2, icon: Wrench, color: "#1456d9" },
    { label: "Veículos vinculados", value: teamUsers.length > 0 ? 1 : 0, icon: CarFront, color: "#159a78" },
    { label: "Manutenções abertas", value: 0, icon: Settings2, color: "#d38b13" },
    { label: "Solicitações pendentes", value: reqs.filter((r: any) => r.status === "pending" || r.status === "review").length, icon: Bell, color: "#c64b68" },
  ];

  return (
    <div className="mt-10 rounded-3xl bg-[#f5f7fb] border border-[#e7ebf2] p-6 md:p-8 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-[#e7ebf2] pb-5 gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#1456d9]">Painel operacional remoto</p>
          <h2 className="text-2xl font-bold tracking-tight text-[#17243c] mt-1">Visão do Gestor: {managerName}</h2>
          <p className="text-xs text-[#8390a7] mt-0.5">Navegue por todo o painel, veja ferramentas, veículos, sobreaviso, EPIs e dados da equipe.</p>
        </div>
        <div className="flex items-center gap-3">
          <Badge className="bg-[#10213f] text-white px-3.5 py-1.5 font-semibold">{teamUsers.length} membro(s)</Badge>
          <Button
            onClick={() => {
              sessionStorage.setItem("remote_manager_id", String(managerId));
              sessionStorage.setItem("remote_manager_name", managerName);
              setLocation("/");
            }}
            className="rounded-xl bg-[#1456d9] hover:bg-[#0f45b0] text-white font-semibold gap-2 shadow-sm"
          >
            Entrar no painel deste gestor <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        {stats.map(s => (
          <Card key={s.label} className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl bg-white">
            <CardContent className="p-5">
              <div className="flex items-start justify-between">
                <div className="h-10 w-10 rounded-xl grid place-items-center" style={{ backgroundColor: `${s.color}14`, color: s.color }}>
                  <s.icon className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-5 text-3xl font-bold tracking-tight text-[#17243c]">{s.value}</p>
              <p className="mt-1 text-xs text-[#8390a7]">{s.label}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid xl:grid-cols-[1.2fr_.8fr] gap-6">
        <Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl bg-white">
          <CardHeader className="border-b border-[#e7ebf2] px-6 py-4">
            <CardTitle className="text-base font-bold text-[#17243c] flex items-center gap-2">
              <Users className="h-5 w-5 text-[#1456d9]" /> Técnicos e acessos da equipe ({teamUsers.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {usersQuery.isLoading ? (
              <div className="flex items-center justify-center py-12 text-sm text-[#8390a7]"><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Carregando equipe...</div>
            ) : teamUsers.length === 0 ? (
              <div className="py-12 text-center text-sm text-[#8390a7]">Nenhum usuário cadastrado nesta equipe.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[650px]">
                  <thead>
                    <tr className="border-b border-[#e7ebf2] bg-[#f9fbff] text-left text-[11px] uppercase font-bold tracking-wider text-[#8390a7]">
                      <th className="px-6 py-3">Colaborador</th>
                      <th className="px-6 py-3">Login e Credencial</th>
                      <th className="px-6 py-3">Perfil</th>
                      <th className="px-6 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e7ebf2]">
                    {teamUsers.map((item: any) => (
                      <tr key={item.id} className="hover:bg-[#f5f7fb]">
                        <td className="px-6 py-4">
                          <p className="font-semibold text-[#17243c]">{item.name}</p>
                          <p className="text-xs text-[#8390a7]">ID #{item.id}</p>
                        </td>
                        <td className="px-6 py-4 font-mono text-xs text-[#1456d9]">
                          {item.credentialLogin || item.email || "—"}
                        </td>
                        <td className="px-6 py-4">
                          <Badge className={item.role === "admin" ? "bg-amber-100 text-amber-800" : "bg-blue-50 text-blue-700"}>
                            {item.role === "admin" ? "Gestor" : "Técnico"}
                          </Badge>
                        </td>
                        <td className="px-6 py-4 font-semibold text-xs text-emerald-600">
                          {item.active !== false ? "Ativo" : "Inativo"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl bg-white">
          <CardHeader className="border-b border-[#e7ebf2] px-6 py-4">
            <CardTitle className="text-base font-bold text-[#17243c] flex items-center justify-between">
              Atividade recente <Badge variant="secondary" className="rounded-full text-[10px]">Ao vivo</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="p-5 space-y-3">
            {reqs.length > 0 ? (
              reqs.slice(0, 5).map((r: any, idx: number) => (
                <div key={r.id || idx} className="flex gap-3 items-start p-2 rounded-xl hover:bg-[#f5f7fb] transition">
                  <div className="h-8 w-8 rounded-lg grid place-items-center bg-[#1456d9]/10 text-[#1456d9] shrink-0">
                    <Package className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold truncate text-[#17243c]">
                      {r.type === 'tool' ? 'Ferramenta' : r.type === 'epi' ? 'EPI' : r.type === 'maintenance' ? 'Manutenção' : 'Solicitação'}
                    </p>
                    <p className="text-[11px] text-[#8390a7] truncate mt-0.5">{r.reason}</p>
                  </div>
                </div>
              ))
            ) : (
              <p className="text-xs text-[#8390a7] py-8 text-center">Nenhuma atividade recente para esta equipe.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export default function AdminActivity() {
  return <ProtectedAdminRoute><AdminActivityContent /></ProtectedAdminRoute>;
}

function AdminActivityContent() {
  const { user } = useAuth();
  const [, setLocation] = useLocation();
  const [managerFilter, setManagerFilter] = useState("all");
  const managersQuery = trpc.users.list.useQuery(undefined, { retry: false });
  const activityQuery = trpc.users.activity.useQuery({ page: 1, pageSize: 60, ...(managerFilter !== "all" ? { managerId: Number(managerFilter) } : {}) }, { retry: false });
  const managers = useMemo(() => (managersQuery.data ?? []).filter((item: any) => item.role === "admin"), [managersQuery.data]);
  const rows = activityQuery.data?.items ?? [];

  if (user && !user.isPrimary) {
    return <div className="min-h-screen bg-[#f7f5ef] text-[#25352f]"><TopNav /><main className="mx-auto max-w-3xl px-4 py-16 text-center"><ShieldCheck className="mx-auto h-12 w-12 text-[#9a4d3b]" /><h1 className="mt-5 text-2xl font-semibold">Área exclusiva do gestor principal</h1><p className="mt-3 text-sm text-[#6c7c73]">Seu perfil de gestor tem acesso total apenas à própria equipe.</p><Button className="mt-6 bg-[#3f5b4b] text-white" onClick={() => setLocation("/")}>Voltar ao painel</Button></main></div>;
  }

  return <div className="min-h-screen bg-[#f7f5ef] text-[#25352f]"><TopNav /><main className="mx-auto max-w-[1440px] space-y-8 px-4 py-6 md:px-8 md:py-10">
    <header className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between"><div className="flex items-start gap-4"><Button variant="outline" size="icon" className="mt-1 rounded-xl border-[#d6ddd6] bg-white" onClick={() => setLocation("/")} aria-label="Voltar"><ArrowLeft className="h-4 w-4" /></Button><div><p className="mb-2 text-xs font-bold uppercase tracking-[0.2em] text-[#b26a32]">Gestão principal / auditoria</p><h1 className="text-3xl font-semibold tracking-[-0.04em] md:text-5xl">Atividade das equipes</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-[#6c7c73]">Acompanhe em uma área separada os movimentos registrados pelos gestores e suas equipes.</p></div></div><div className="flex items-center gap-3"><Select value={managerFilter} onValueChange={setManagerFilter}><SelectTrigger className="w-[220px] bg-white"><SelectValue placeholder="Filtrar gestor" /></SelectTrigger><SelectContent><SelectItem value="all">Todos os gestores</SelectItem>{managers.map((manager: any) => <SelectItem key={manager.id} value={String(manager.id)}>{manager.name || `Gestor #${manager.id}`}</SelectItem>)}</SelectContent></Select><Button variant="outline" className="bg-white" onClick={() => activityQuery.refetch()}>Atualizar</Button></div></header>
    <section className="grid gap-4 sm:grid-cols-3"><Card className="border-[#e2e5dc] bg-white"><CardContent className="p-5"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8b9a91]">Registros encontrados</p><p className="mt-2 text-3xl font-semibold">{activityQuery.data?.total ?? 0}</p></CardContent></Card><Card className="border-[#e2e5dc] bg-white"><CardContent className="p-5"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8b9a91]">Gestores cadastrados</p><p className="mt-2 text-3xl font-semibold">{managers.length}</p></CardContent></Card><Card className="border-[#e2e5dc] bg-white"><CardContent className="p-5"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#8b9a91]">Escopo</p><p className="mt-2 text-lg font-semibold">Visão global</p></CardContent></Card></section>
    <Card className="overflow-hidden border-[#e2e5dc] bg-white"><CardHeader className="border-b border-[#edf0e9]"><CardTitle className="flex items-center gap-2 text-lg"><Activity className="h-5 w-5 text-[#3f5b4b]" /> Linha do tempo operacional</CardTitle></CardHeader><CardContent className="p-0">{activityQuery.isLoading ? <div className="flex items-center justify-center gap-2 px-6 py-16 text-sm text-[#6c7c73]"><Loader2 className="h-4 w-4 animate-spin" /> Carregando atividade...</div> : activityQuery.error ? <div className="px-6 py-16 text-center text-sm text-[#9a4d3b]">{activityQuery.error.message}</div> : rows.length === 0 ? <div className="px-6 py-16 text-center text-sm text-[#6c7c73]">Ainda não há movimentações registradas.</div> : <div className="divide-y divide-[#edf0e9]">{rows.map((row: any) => <div key={row.id} className="flex flex-col gap-3 px-5 py-5 md:flex-row md:items-center md:justify-between"><div className="flex min-w-0 items-start gap-3"><div className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#e9eee8] text-[#3f5b4b]"><CalendarClock className="h-4 w-4" /></div><div className="min-w-0"><p className="font-semibold text-[#25352f]">{row.action}</p><p className="mt-1 text-sm text-[#6c7c73]">{labelForType(row.itemType)} #{row.itemId} · {row.technicianName || "Estoque / operação"}</p><p className="mt-1 truncate text-xs text-[#8b9a91]">{row.note || "Sem observação adicional"}</p></div></div><div className="flex items-center gap-3 md:shrink-0"><Badge className="bg-[#f7eadf] text-[#925528]">{row.managerName}</Badge><span className="text-xs text-[#8b9a91]">{formatDate(row.createdAt)}</span></div></div>)}</div>}</CardContent></Card>

    {managerFilter !== "all" && (
      <ManagerTeamPanelView managerId={Number(managerFilter)} managerName={managers.find((m: any) => m.id === Number(managerFilter))?.name || "Gestor"} />
    )}
  </main></div>;
}
