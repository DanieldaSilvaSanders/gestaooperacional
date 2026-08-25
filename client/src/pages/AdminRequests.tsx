import { useAuth } from "@/_core/hooks/useAuth";
import { ProtectedAdminRoute } from "@/components/ProtectedAdminRoute";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc";
import { formatDateOnly } from "@/lib/dateUtils";
import { TopNav } from "@/components/TopNav";
import { ImageViewer } from "@/components/ImageViewer";
import { toast } from "sonner";
import { ChevronLeft, CheckCircle2, XCircle, Clock, Eye } from "lucide-react";
import { useState } from "react";
import { useLocation } from "wouter";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function AdminRequests() {
  return (
    <ProtectedAdminRoute>
      <AdminRequestsContent />
    </ProtectedAdminRoute>
  );
}

function AdminRequestsContent() {
  const { user } = useAuth();
  const utils = trpc.useUtils();
  const [, setLocation] = useLocation();
  const [responseNote, setResponseNote] = useState("");
  const [selectedRequest, setSelectedRequest] = useState<any>(null);
  const [scheduleForm, setScheduleForm] = useState({ scheduledAt: "", location: "", serviceDescription: "" });
  const [typeFilter, setTypeFilter] = useState<"all" | "maintenance" | "oncall" | "epi" | "tool">("all");
  const [activeTab, setActiveTab] = useState<string>("pending");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTechnicianId, setSelectedTechnicianId] = useState<string>("all");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [fullscreenImage, setFullscreenImage] = useState<string | null>(null);

  const usersQuery = trpc.users.list.useQuery(undefined, { retry: false });
  const allUsers = usersQuery.data ?? [];

  const baseQueryInput = {
    search: searchQuery || undefined,
    type: typeFilter,
    technicianId: selectedTechnicianId !== "all" ? Number(selectedTechnicianId) : undefined,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
  };

  const { data: summaryData } = trpc.requests.list.useQuery({ ...baseQueryInput, pageSize: 1 });

  const queryInput = {
    ...baseQueryInput,
    status: activeTab === "completed" ? "approved" : activeTab,
  };

  const [page, setPage] = useState(1);
  const { data: requestsData, refetch: refetchRequests } = trpc.requests.list.useQuery({ ...queryInput, page, pageSize: 9 });
  const requests = requestsData?.items ?? [];
  const totalPages = Math.ceil((requestsData?.total ?? 0) / 9) || 1;

  const pendingCount = summaryData?.pendingCount ?? 0;
  const reviewCount = summaryData?.reviewCount ?? 0;
  const completedCount = summaryData?.completedCount ?? 0;
  const { data: maintenances = [], refetch: refetchMaintenances } = trpc.vehicles.maintenances.useQuery({ vehicleId: 0 });
  const updateStatusMutation = trpc.requests.updateStatus.useMutation({
    onSuccess: () => {
      toast.success("Status atualizado");
      setResponseNote("");
      setSelectedRequest(null);
      refetchRequests();
      utils.onCall.list.invalidate();
      utils.onCall.swapRequests.invalidate();
    },
    onError: (err) => toast.error(err.message),
  });
  const scheduleMaintenanceMutation = trpc.vehicles.scheduleMaintenance.useMutation({
    onSuccess: () => {
      toast.success("Manutenção aprovada e agendada");
      setScheduleForm({ scheduledAt: "", location: "", serviceDescription: "" });
      setSelectedRequest(null);
      refetchRequests();
      refetchMaintenances();
    },
    onError: (err) => toast.error(err.message),
  });

  const approveRequest = (req: any) => {
    if (req.type === "maintenance") {
      if (!req.maintenanceId || !scheduleForm.scheduledAt || !scheduleForm.location.trim() || !scheduleForm.serviceDescription.trim()) {
        toast.error("Informe data/hora, local e descrição do serviço.");
        return;
      }
      scheduleMaintenanceMutation.mutate({ id: req.maintenanceId, ...scheduleForm });
      return;
    }
    updateStatusMutation.mutate({ id: req.id, status: "approved", responseNote: responseNote || undefined });
  };

  const getTypeLabel = (type: string) => {
    switch (type) {
      case "tool":
        return "Ferramenta";
      case "epi":
        return "EPI";
      case "maintenance":
        return "Manutenção";
      case "oncall":
        return "Sobreaviso";
      default:
        return type;
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case "oncall":
        return "bg-amber-100 text-amber-800";
      case "epi":
        return "bg-green-100 text-green-800";
      case "tool":
        return "bg-purple-100 text-purple-800";
      case "maintenance":
        return "bg-blue-100 text-blue-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "pending":
        return "bg-yellow-100 text-yellow-800";
      case "approved":
        return "bg-green-100 text-green-800";
      case "rejected":
        return "bg-red-100 text-red-800";
      case "review":
        return "bg-blue-100 text-blue-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "pending":
        return "Pendente";
      case "approved":
        return "Aprovada";
      case "rejected":
        return "Recusada";
      case "review":
        return "Em análise";
      default:
        return status;
    }
  };

  const pendingRequests = activeTab === "pending" ? requests : [];
  const reviewRequests = activeTab === "review" ? requests : [];
  const completedRequests = activeTab === "completed" ? requests : [];
  
  const pendingMaintenances = maintenances.filter((m: any) => m.status === "pending");
  const reviewMaintenances = maintenances.filter((m: any) => m.status === "review");
  const completedMaintenances = maintenances.filter((m: any) => m.status === "completed" || m.status === "rejected");

  const RequestCard = ({ req }: { req: any }) => (
    <Card className="border-0 shadow-[0_4px_12px_rgba(26,48,86,.08)] rounded-xl overflow-hidden hover:shadow-lg transition">
      <CardContent className="p-4">
        <div className="flex items-start justify-between mb-3">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-2">
              <Badge className={getTypeColor(req.type)}>{getTypeLabel(req.type)}</Badge>
              <Badge className={getStatusColor(req.status)}>{getStatusLabel(req.status)}</Badge>
            </div>
            {(() => {
              const reasonText = req.reason || "";
              const matches = Array.from(reasonText.matchAll(/\[Foto:\s*([^\]]+)\]/g)) as RegExpExecArray[];
              const photoUrls = matches.map(m => m[1].trim());
              const cleanReason = reasonText.replace(/\[Foto:\s*[^\]]+\]/g, "").trim();
              return (
                <div className="space-y-2">
                  {req.responseNote && (
                    <div className="rounded-lg border-l-2 border-[#159a78] bg-[#f0faf6] p-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-wide text-[#159a78]">Observação do gestor</p>
                      <p className="mt-1 text-xs text-[#17243c]">{req.responseNote}</p>
                    </div>
                  )}
                  <div className="rounded-lg border-l-2 border-[#1456d9] bg-[#f5f8ff] p-2.5">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-[#1456d9]">Observação do técnico</p>
                    <p className="mt-1 font-semibold text-sm text-[#17243c]">{cleanReason || reasonText}</p>
                  </div>
                  {photoUrls.length > 0 && (
                    <div className="mt-2">
                      <p className="text-xs font-semibold text-[#8390a7] mb-1.5">Fotos anexadas pelo técnico ({photoUrls.length}):</p>
                      <div className="flex flex-wrap gap-2">
                        {photoUrls.map((pUrl, idx) => (
                          <div key={idx} className="relative w-24 h-24 rounded-lg overflow-hidden border border-[#dfe6f2] bg-[#f8fafd] group cursor-pointer" onClick={() => setFullscreenImage(pUrl)}>
                            <img src={pUrl} alt={`Foto ${idx + 1}`} className="h-full w-full object-cover group-hover:scale-105 transition" loading="lazy" decoding="async" width={96} height={96} referrerPolicy="no-referrer" />
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-[10px] font-medium transition">
                              Ver #{idx + 1}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
            <div className="flex flex-wrap items-center gap-2 mt-2">
              <span className="text-xs bg-[#e7ebf2] text-[#17243c] px-2 py-0.5 rounded-md font-medium">
                Item: {req.epiName || req.toolName || (req.vehicleModel ? `${req.vehicleModel} (${req.vehiclePlate})` : null) || req.maintLocation || "Geral"} {req.itemId ? `(ID: ${req.itemId})` : ""}
              </span>
              <span className="text-xs text-[#8390a7]">Técnico ID: {req.technicianId} {req.technicianName ? `(${req.technicianName})` : ""}</span>
            </div>
          </div>
        </div>

        {/* Linha do Tempo com data e hora exatas de cada etapa */}
        <div className="bg-[#f8fafd] rounded-xl p-3 mb-3 border border-[#e7ebf2] space-y-1.5">
          <p className="text-[11px] font-bold tracking-wider text-[#10213f] uppercase mb-1">Linha do Tempo de Execução</p>
          <div className="text-xs space-y-1 text-[#42526e]">
            {req.createdAt && (
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-blue-500 inline-block flex-shrink-0" />
                <span><strong className="text-[#10213f]">Criado:</strong> {new Date(req.createdAt).toLocaleString("pt-BR")}</span>
              </div>
            )}
            {req.reviewedAt && (
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-amber-500 inline-block flex-shrink-0" />
                <span><strong className="text-[#10213f]">Em análise:</strong> {new Date(req.reviewedAt).toLocaleString("pt-BR")}</span>
              </div>
            )}
            {req.resolvedAt && (
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500 inline-block flex-shrink-0" />
                <span>
                  <strong className="text-[#10213f]">
                    {req.resolutionDestination === "manutencao" ? "Enviado para Manutenção:" : req.resolutionDestination === "descarte" ? "Enviado para Descarte:" : req.status === "approved" ? "Aprovado / Concluído:" : "Encerrado / Recusado:"}
                  </strong> {new Date(req.resolvedAt).toLocaleString("pt-BR")}
                </span>
              </div>
            )}
            {req.returnedAt && (
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-purple-500 inline-block flex-shrink-0" />
                <span><strong className="text-[#10213f]">Retornado ao Técnico:</strong> {new Date(req.returnedAt).toLocaleString("pt-BR")}</span>
              </div>
            )}
            {!req.reviewedAt && !req.resolvedAt && req.status === "pending" && (
              <p className="text-[11px] text-amber-600 italic">Aguardando análise inicial do gestor...</p>
            )}
          </div>
        </div>


        {(req.status === "pending" || req.status === "review") && (
          <div className="flex flex-wrap gap-2 pt-3 border-t border-[#e7ebf2]">
            {req.type === "oncall" ? (
              <>
                <Button
                  size="sm"
                  className="h-8 text-xs bg-emerald-600 hover:bg-emerald-700 text-white"
                  onClick={() =>
                    updateStatusMutation.mutate({
                      id: req.id,
                      status: "approved",
                      responseNote: req.targetDate
                        ? `Troca de sobreaviso aprovada para ${formatDateOnly(req.targetDate)}.`
                        : "Troca de sobreaviso aprovada.",
                    })
                  }
                  disabled={updateStatusMutation.isPending}
                >
                  <CheckCircle2 className="h-3 w-3 mr-1" />
                  Aprovado
                </Button>
                <Button
                  size="sm"
                  className="h-8 text-xs bg-red-600 hover:bg-red-700 text-white"
                  onClick={() =>
                    updateStatusMutation.mutate({
                      id: req.id,
                      status: "rejected",
                      responseNote: "Troca de sobreaviso recusada pelo gestor.",
                    })
                  }
                  disabled={updateStatusMutation.isPending}
                >
                  <XCircle className="h-3 w-3 mr-1" />
                  Recusado
                </Button>
              </>
            ) : (
              <>
                {/* Aprovar com Descarte */}
                <Button
                  size="sm"
                  className="h-8 text-xs bg-red-600 hover:bg-red-700 text-white"
                  onClick={() =>
                    updateStatusMutation.mutate({
                      id: req.id,
                      status: "approved",
                      resolutionDestination: "descarte",
                      responseNote: "Aprovado para descarte. Item separado do estoque disponível.",
                    })
                  }
                  disabled={updateStatusMutation.isPending}
                >
                  <CheckCircle2 className="h-3 w-3 mr-1" />
                  Aprovado / Descarte
                </Button>

                {/* Aprovar com Manutenção */}
                <Button
                  size="sm"
                  className="h-8 text-xs bg-amber-500 hover:bg-amber-600 text-white"
                  onClick={() =>
                    updateStatusMutation.mutate({
                      id: req.id,
                      status: "approved",
                      resolutionDestination: "manutencao",
                      responseNote: "Aprovado para manutenção. Item separado do estoque disponível.",
                    })
                  }
                  disabled={updateStatusMutation.isPending}
                >
                  <CheckCircle2 className="h-3 w-3 mr-1" />
                  Aprovado / Manutenção
                </Button>

                {/* Recusado */}
                <Button
                  size="sm"
                  className="h-8 text-xs bg-red-600 hover:bg-red-700 text-white"
                  onClick={() =>
                    updateStatusMutation.mutate({
                      id: req.id,
                      status: "rejected",
                      responseNote: "Solicitação recusada pelo gestor.",
                    })
                  }
                  disabled={updateStatusMutation.isPending}
                >
                  <XCircle className="h-3 w-3 mr-1" />
                  Recusado
                </Button>

                {req.status === "pending" && (
                  <Button
                    size="sm"
                    className="h-8 text-xs bg-blue-600 hover:bg-blue-700 text-white"
                    onClick={() =>
                      updateStatusMutation.mutate({
                        id: req.id,
                        status: "review",
                        responseNote: "Solicitação em análise pelo gestor.",
                      })
                    }
                    disabled={updateStatusMutation.isPending}
                  >
                    <Clock className="h-3 w-3 mr-1" />
                    Em análise
                  </Button>
                )}
              </>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="min-h-screen bg-[#f5f7fb]">
      <TopNav />
      <div className="p-6 md:p-10 max-w-[1500px] mx-auto">
        {/* Header */}
        <div className="flex items-center gap-4 mb-8">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setLocation("/")}
            className="rounded-lg"
          >
            <ChevronLeft className="h-4 w-4 mr-2" />
            Voltar
          </Button>
          <div>
            <p className="text-sm font-semibold text-[#1456d9] mb-1">CENTRAL DO GESTOR</p>
            <h1 className="text-3xl font-bold tracking-[-.03em]">Revisar Solicitações</h1>
            <p className="mt-2 text-sm text-[#8390a7]">Gerencie todas as solicitações de troca, EPIs e manutenção.</p>
          </div>
        </div>

        {/* Stats */}
        <div className="grid md:grid-cols-3 gap-4 mb-8">
          <Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl">
            <CardContent className="p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs text-[#8390a7] font-semibold mb-2">PENDENTES</p>
                  <p className="text-3xl font-bold text-[#17243c]">{pendingCount}</p>
                </div>
                <div className="h-10 w-10 rounded-xl bg-yellow-100 text-yellow-600 grid place-items-center">
                  <Clock className="h-5 w-5" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl">
            <CardContent className="p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs text-[#8390a7] font-semibold mb-2">EM ANÁLISE</p>
                  <p className="text-3xl font-bold text-[#17243c]">{reviewCount}</p>
                </div>
                <div className="h-10 w-10 rounded-xl bg-blue-100 text-blue-600 grid place-items-center">
                  <Eye className="h-5 w-5" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl">
            <CardContent className="p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs text-[#8390a7] font-semibold mb-2">CONCLUÍDAS</p>
                  <p className="text-3xl font-bold text-[#17243c]">{completedCount}</p>
                </div>
                <div className="h-10 w-10 rounded-xl bg-green-100 text-green-600 grid place-items-center">
                  <CheckCircle2 className="h-5 w-5" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filtros e Busca Avançada */}
        <Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl mb-6 p-5 bg-white">
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <Label className="text-xs font-semibold text-[#8390a7] mb-1.5 block">Buscar por texto</Label>
              <Input
                placeholder="Motivo ou resposta..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-10 text-sm rounded-xl border-[#e7ebf2]"
              />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#8390a7] mb-1.5 block">Filtrar por técnico</Label>
              <select
                value={selectedTechnicianId}
                onChange={(e) => setSelectedTechnicianId(e.target.value)}
                className="w-full h-10 px-3 text-sm rounded-xl border border-[#e7ebf2] bg-white text-[#17243c] focus:outline-none focus:ring-2 focus:ring-[#1456d9]"
              >
                <option value="all">Todos os técnicos</option>
                {allUsers.map((u: any) => (
                  <option key={u.id} value={String(u.id)}>{u.name || u.email}</option>
                ))}
              </select>
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#8390a7] mb-1.5 block">Data inicial</Label>
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="h-10 text-sm rounded-xl border-[#e7ebf2]"
              />
            </div>
            <div>
              <Label className="text-xs font-semibold text-[#8390a7] mb-1.5 block">Data final</Label>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="h-10 text-sm rounded-xl border-[#e7ebf2]"
              />
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 mt-4 pt-4 border-t border-[#e7ebf2]">
            <div className="flex flex-wrap gap-2 items-center" role="group" aria-label="Filtrar solicitações por tipo">
              <span className="text-xs font-semibold text-[#8390a7] mr-2">Tipo:</span>
              {([ ["all", "Todos"], ["maintenance", "Manutenção"], ["oncall", "Sobreaviso"], ["epi", "EPI"], ["tool", "Ferramenta"] ] as const).map(([value, label]) => (
                <Button key={value} type="button" size="sm" variant={typeFilter === value ? "default" : "outline"} onClick={() => setTypeFilter(value)} className="rounded-full text-xs">
                  {label}
                </Button>
              ))}
            </div>
            {(searchQuery || selectedTechnicianId !== "all" || startDate || endDate || typeFilter !== "all") && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedTechnicianId("all");
                  setStartDate("");
                  setEndDate("");
                  setTypeFilter("all");
                }}
                className="text-xs text-[#1456d9] hover:underline"
              >
                Limpar filtros
              </Button>
            )}
          </div>
        </Card>

        {/* Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
          <TabsList className="grid w-full max-w-md grid-cols-3 bg-[#e7ebf2]">
            <TabsTrigger value="pending" className="rounded-lg">
              Pendentes ({pendingCount})
            </TabsTrigger>
            <TabsTrigger value="review" className="rounded-lg">
              Em análise ({reviewCount})
            </TabsTrigger>
            <TabsTrigger value="completed" className="rounded-lg">
              Concluídas ({completedCount})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="pending" className="space-y-3">
            {pendingRequests.length === 0 ? (
              <Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl">
                <CardContent className="p-12 text-center">
                  <CheckCircle2 className="h-12 w-12 text-green-600 mx-auto mb-4" />
                  <p className="text-[#8390a7] font-semibold">Nenhuma solicitação pendente</p>
                  <p className="text-xs text-[#8390a7] mt-1">Nenhuma solicitação de troca pendente!</p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {pendingRequests.map((req: any) => (
                  <RequestCard key={req.id} req={req} />
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="review" className="space-y-3">
            {reviewRequests.length === 0 ? (
              <Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl">
                <CardContent className="p-12 text-center">
                  <Eye className="h-12 w-12 text-blue-600 mx-auto mb-4" />
                  <p className="text-[#8390a7] font-semibold">Nenhuma solicitação em análise</p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {reviewRequests.map((req: any) => (
                  <RequestCard key={req.id} req={req} />
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="completed" className="space-y-3">
            {completedRequests.length === 0 ? (
              <Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl">
                <CardContent className="p-12 text-center">
                  <CheckCircle2 className="h-12 w-12 text-green-600 mx-auto mb-4" />
                  <p className="text-[#8390a7] font-semibold">Nenhuma solicitação concluída</p>
                </CardContent>
              </Card>
            ) : (
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {completedRequests.map((req: any) => (
                  <RequestCard key={req.id} req={req} />
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-4 mt-4 bg-white p-4 rounded-2xl border border-[#e7ebf2] shadow-sm">
            <p className="text-xs text-[#8390a7]">Página {page} de {totalPages} (Total: {requestsData?.total ?? 0} solicitações)</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setPage(p => Math.max(p - 1, 1))} disabled={page === 1}>Anterior</Button>
              <Button variant="outline" size="sm" onClick={() => setPage(p => Math.min(p + 1, totalPages))} disabled={!requestsData?.hasNextPage && page >= totalPages}>Próxima</Button>
            </div>
          </div>
        )}
        {fullscreenImage && (
          <ImageViewer
            src={fullscreenImage}
            captions={["Foto da solicitação"]}
            onClose={() => setFullscreenImage(null)}
          />
        )}
      </div>
    </div>
  );
}
