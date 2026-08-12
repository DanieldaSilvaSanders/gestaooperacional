import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { MobileAppNav } from "@/components/MobileAppNav";
import { TopNav } from "@/components/TopNav";
import { Badge } from "@/components/ui/badge";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import { ChevronRight, Plus, Trash2, AlertCircle, CheckCircle2, Clock, ShieldCheck, Camera, History } from "lucide-react";
import { ItemLogsModal } from "@/components/ItemLogsModal";
import { ImageViewer } from "@/components/ImageViewer";
import { useRef, useState } from "react";

export default function EPIs() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [page, setPage] = useState(1);
  const [searchId, setSearchId] = useState("");
  const [searchText, setSearchText] = useState("");

  const { data: users = [] } = trpc.users.list.useQuery();
  const { data: requestsData } = trpc.requests.list.useQuery({ pageSize: 50 });
  const requests = requestsData?.items ?? [];
  const utils = trpc.useUtils();
  const { data: episData, refetch: refetchEpis } = trpc.epis.list.useQuery({ page, pageSize: 10, search: searchText || undefined, searchId: searchId || undefined });
  const epis = episData?.items ?? [];
  const totalPages = Math.ceil((episData?.total ?? 0) / 10) || 1;
  const filteredEpis = epis;

  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showSwapDialog, setShowSwapDialog] = useState(false);
  const [selectedEpi, setSelectedEpi] = useState<any>(null);
  const [selectedTechnicianId, setSelectedTechnicianId] = useState<string>("");
  const [formData, setFormData] = useState({ name: "", status: "Em uso" });
  const [swapReason, setSwapReason] = useState("");
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [photoEpiId, setPhotoEpiId] = useState<number | null>(null);
  const [historyTarget, setHistoryTarget] = useState<{ id: number; name: string } | null>(null);
  const photoFileRef = useRef<HTMLInputElement>(null);

  const uploadPhotoMutation = trpc.photos.upload.useMutation({
    onSuccess: () => { if (photoEpiId) utils.photos.list.invalidate({ entityType: "epi", entityId: photoEpiId }); toast.success("Foto do EPI enviada"); setPhotoEpiId(null); },
    onError: (err) => toast.error(err.message),
  });

  const handlePhotoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !photoEpiId) return;
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = (reader.result as string).split(",")[1];
      uploadPhotoMutation.mutate({ entityType: "epi", entityId: photoEpiId, fileName: file.name, mimeType: file.type, base64 });
    };
    reader.readAsDataURL(file);
    event.target.value = "";
  };

  const createEpiMutation = trpc.epis.create.useMutation({
    onSuccess: () => {
      toast.success("EPI cadastrado com sucesso");
      setShowCreateDialog(false);
      setFormData({ name: "", status: "Em uso" });
      setSelectedTechnicianId("");
      refetchEpis();
    },
    onError: (err) => toast.error(err.message),
  });

  const updateEpiMutation = trpc.epis.update.useMutation({
    onSuccess: () => {
      toast.success("EPI atualizado com sucesso");
      refetchEpis();
    },
    onError: (err) => toast.error(err.message),
  });

  const deleteEpiMutation = trpc.epis.delete.useMutation({
    onSuccess: () => {
      toast.success("EPI removido com sucesso");
      setDeleteId(null);
      refetchEpis();
    },
    onError: (err) => toast.error(err.message),
  });

  const updateStatusMutation = trpc.requests.updateStatus.useMutation({
    onSuccess: () => {
      toast.success("Status atualizado");
      refetchEpis();
    },
    onError: (err) => toast.error(err.message),
  });

  const requestSwapMutation = trpc.epis.requestSwap.useMutation({
    onSuccess: () => {
      toast.success("Solicitação de troca enviada");
      setShowSwapDialog(false);
      setSwapReason("");
      setSelectedEpi(null);
      refetchEpis();
    },
    onError: (err) => toast.error(err.message),
  });

  const handleCreateEpi = () => {
    if (!formData.name) {
      toast.error("Preencha o nome do EPI");
      return;
    }
    const techId = selectedTechnicianId && selectedTechnicianId !== "none" ? parseInt(selectedTechnicianId) : undefined;
    createEpiMutation.mutate({
      technicianId: techId,
      name: formData.name,
      status: techId ? formData.status : "Disponível",
    });
  };

  const handleRequestSwap = () => {
    if (!swapReason) {
      toast.error("Informe o motivo da troca");
      return;
    }
    requestSwapMutation.mutate({
      epiId: selectedEpi.id,
      reason: swapReason,
    });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Em uso":
        return "bg-green-100 text-green-800";
      case "Revisão":
        return "bg-yellow-100 text-yellow-800";
      case "Danificado":
        return "bg-red-100 text-red-800";
      case "Troca solicitada":
        return "bg-purple-100 text-purple-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "Em uso":
        return <CheckCircle2 className="h-4 w-4" />;
      case "Revisão":
        return <Clock className="h-4 w-4" />;
      case "Danificado":
        return <AlertCircle className="h-4 w-4" />;
      case "Troca solicitada":
        return <Clock className="h-4 w-4" />;
      default:
        return <ShieldCheck className="h-4 w-4" />;
    }
  };

  const getRequestStatus = (status: string) => {
    switch (status) {
      case "pending":
        return { label: "Pendente", color: "bg-yellow-100 text-yellow-800" };
      case "approved":
        return { label: "Aprovada", color: "bg-green-100 text-green-800" };
      case "rejected":
        return { label: "Recusada", color: "bg-red-100 text-red-800" };
      case "review":
        return { label: "Em análise", color: "bg-blue-100 text-blue-800" };
      default:
        return { label: status, color: "bg-gray-100 text-gray-800" };
    }
  };

  const epiRequests = requests.filter((r: any) => r.type === "epi");

  return (
    <div className="min-h-screen bg-[#f5f7fb]">
      <TopNav />
      <div className="p-6 md:p-10 max-w-[1500px] mx-auto">
        <MobileAppNav />
        {/* Header */}
        <div className="flex items-end justify-between mb-8">
          <div>
            <p className="text-sm font-semibold text-[#1456d9] mb-1">CONFORMIDADE</p>
            <h1 className="text-3xl font-bold tracking-[-.03em]">Checklist de EPIs</h1>
            <p className="mt-2 text-sm text-[#8390a7]">Gerencie equipamentos de proteção individual e solicitações de troca.</p>
          </div>
          {isAdmin && (
            <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
              <DialogTrigger asChild>
                <Button className="rounded-xl bg-[#d9f36a] hover:bg-[#c6e354] text-[#10213f] gap-2">
                  <Plus className="h-4 w-4" />
                  Novo EPI
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>Cadastrar novo EPI</DialogTitle>
                  <DialogDescription>Adicione um novo equipamento de proteção à equipe.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="technician">Técnico (Opcional - deixar em branco para estoque)</Label>
                    <Select value={selectedTechnicianId} onValueChange={setSelectedTechnicianId}>
                      <SelectTrigger id="technician">
                        <SelectValue placeholder="Nenhum (Disponível em estoque)" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Nenhum (Disponível em estoque)</SelectItem>
                        {users
                          .filter((u: any) => u.role === "user")
                          .map((u: any) => (
                            <SelectItem key={u.id} value={u.id.toString()}>
                              {u.name}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label htmlFor="name">Nome do EPI</Label>
                    <Input
                      id="name"
                      placeholder="Ex: Capacete de proteção"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    />
                  </div>
                  <div>
                    <Label htmlFor="status">Status</Label>
                    <Select value={formData.status} onValueChange={(val) => setFormData({ ...formData, status: val })}>
                      <SelectTrigger id="status">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="Em uso">Em uso</SelectItem>
                        <SelectItem value="Revisão">Revisão</SelectItem>
                        <SelectItem value="Danificado">Danificado</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <Button
                    onClick={handleCreateEpi}
                    disabled={createEpiMutation.isPending}
                    className="w-full bg-[#1456d9] hover:bg-[#0d3fa0]"
                  >
                    {createEpiMutation.isPending ? "Cadastrando..." : "Cadastrar EPI"}
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>

        {/* Barra de pesquisa por ID e nome */}
        <div className="bg-white p-4 rounded-2xl border border-[#e7ebf2] shadow-sm mb-6 flex flex-wrap gap-4 items-center">
          <div className="w-40">
            <Label className="text-xs text-[#8390a7] mb-1 block">Pesquisar por ID</Label>
            <Input placeholder="Ex: 3" value={searchId} onChange={e => setSearchId(e.target.value)} className="h-9 text-xs rounded-xl" />
          </div>
          <div className="flex-1 min-w-[200px]">
            <Label className="text-xs text-[#8390a7] mb-1 block">Pesquisar por nome</Label>
            <Input placeholder="Ex: Capacete..." value={searchText} onChange={e => setSearchText(e.target.value)} className="h-9 text-xs rounded-xl" />
          </div>
          {(searchId || searchText) && (
            <Button variant="ghost" size="sm" onClick={() => { setSearchId(""); setSearchText(""); }} className="text-xs text-[#1456d9] mt-5">
              Limpar busca
            </Button>
          )}
        </div>

        {/* EPIs Grid */}
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
          {filteredEpis.map((epi: any) => {
            const assignedTech = users.find((u: any) => u.id === epi.technicianId);
            return (
            <Card key={epi.id} className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl overflow-hidden hover:shadow-lg transition">
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[10px] font-bold bg-[#e8efff] text-[#1456d9] px-1.5 py-0.5 rounded">ID #{epi.id}</span>
                      <CardTitle className="text-base">{epi.name}</CardTitle>
                    </div>
                    <p className="text-xs text-[#8390a7]">Técnico: {assignedTech?.name || "Nenhum"}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => setHistoryTarget({ id: epi.id, name: epi.name })} className="p-2 hover:bg-[#f3e8ff] rounded-lg text-[#7c3aed] transition" title="Histórico de movimentações">
                      <History className="h-4 w-4" />
                    </button>
                    {isAdmin && (
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <button
                            onClick={() => setDeleteId(epi.id)}
                            className="p-2 hover:bg-red-50 rounded-lg text-red-600 transition"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Remover EPI</AlertDialogTitle>
                            <AlertDialogDescription>Tem certeza que deseja remover este EPI?</AlertDialogDescription>
                          </AlertDialogHeader>
                          <div className="flex gap-3">
                            <AlertDialogCancel onClick={() => setDeleteId(null)}>Cancelar</AlertDialogCancel>
                            <AlertDialogAction
                              onClick={() => deleteEpiMutation.mutate({ id: epi.id })}
                              className="bg-red-600 hover:bg-red-700"
                            >
                              Remover
                            </AlertDialogAction>
                          </div>
                        </AlertDialogContent>
                      </AlertDialog>
                  )}
                  </div>
                </div>
              </CardHeader>
              {isAdmin && (
                <div className="px-6 pb-3 pt-0">
                  <Label className="text-[11px] text-[#8390a7] mb-1 block">Atribuir / Retirar técnico:</Label>
                  <select
                    value={epi.technicianId || ""}
                    onChange={(e) => updateEpiMutation.mutate({ id: epi.id, technicianId: Number(e.target.value) || 0 })}
                    className="w-full h-8 px-2 text-xs rounded-lg border border-[#e7ebf2] bg-white text-[#17243c]"
                  >
                    <option value="0">Sem técnico (Retirar)</option>
                    {users.filter((u: any) => u.role === "user").map((u: any) => (
                      <option key={u.id} value={u.id}>{u.name || "Técnico"}</option>
                    ))}
                  </select>
                </div>
              )}
              <CardContent className="space-y-3">
                <div className="flex items-center gap-2">
                  <div className={`p-2 rounded-lg ${epi.technicianId && epi.technicianId > 0 ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
                    {epi.technicianId && epi.technicianId > 0 ? <Clock className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
                  </div>
                  <Badge className={`rounded-full text-[11px] font-semibold ${epi.technicianId && epi.technicianId > 0 ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
                    {epi.technicianId && epi.technicianId > 0 ? "Em uso" : "Disponível — em estoque"}
                  </Badge>
                </div>
                {epi.note && (
                  <div className="bg-[#f5f7fb] p-3 rounded-lg">
                    <p className="text-xs text-[#8390a7] font-semibold mb-1">Observação:</p>
                    <p className="text-sm text-[#17243c]">{epi.note}</p>
                  </div>
                )}
                <EpiPhotos epiId={epi.id} />
                <div className="space-y-2 pt-2 border-t border-[#e7ebf2]">
                  <Button variant="outline" className="w-full text-xs h-8" disabled={uploadPhotoMutation.isPending} onClick={() => { setPhotoEpiId(epi.id); photoFileRef.current?.click(); }}><Camera className="mr-1 h-3.5 w-3.5" />Anexar foto</Button>
                  {!isAdmin && (
                    <>
                      <Dialog open={showSwapDialog && selectedEpi?.id === epi.id} onOpenChange={(open) => {
                        if (open) {
                          setSelectedEpi(epi);
                          setShowSwapDialog(true);
                        } else {
                          setShowSwapDialog(false);
                          setSelectedEpi(null);
                        }
                      }}>
                        <DialogTrigger asChild>
                          <Button variant="outline" className="w-full text-xs h-8">
                            Solicitar troca
                          </Button>
                        </DialogTrigger>
                        <DialogContent className="sm:max-w-md">
                          <DialogHeader>
                            <DialogTitle>Solicitar troca de EPI</DialogTitle>
                            <DialogDescription>Informe o motivo da solicitação.</DialogDescription>
                          </DialogHeader>
                          <div className="space-y-4">
                            <div>
                              <Label htmlFor="reason">Motivo</Label>
                              <Textarea
                                id="reason"
                                placeholder="Descreva o motivo da troca..."
                                value={swapReason}
                                onChange={(e) => setSwapReason(e.target.value)}
                                className="min-h-[100px]"
                              />
                            </div>
                            <Button
                              onClick={handleRequestSwap}
                              disabled={requestSwapMutation.isPending}
                              className="w-full bg-[#1456d9] hover:bg-[#0d3fa0]"
                            >
                              {requestSwapMutation.isPending ? "Enviando..." : "Enviar solicitação"}
                            </Button>
                          </div>
                        </DialogContent>
                      </Dialog>
                      <Button
                        variant="outline"
                        className="w-full text-xs h-8"
                        onClick={() => {
                          const newNote = prompt("Adicione uma observação:", epi.note || "");
                          if (newNote !== null) {
                            updateEpiMutation.mutate({
                              id: epi.id,
                              note: newNote,
                            });
                          }
                        }}
                      >
                        Adicionar observação
                      </Button>
                    </>
                  )}
                  {isAdmin && (
                    <Button
                      variant="outline"
                      className="w-full text-xs h-8"
                      onClick={() => {
                        const newStatus = prompt("Novo status (Em uso/Revisão/Danificado/Troca solicitada):", epi.status);
                        if (newStatus) {
                          updateEpiMutation.mutate({
                            id: epi.id,
                            status: newStatus,
                          });
                        }
                      }}
                    >
                      Editar status
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          );})}
        </div>
        <input ref={photoFileRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />

        {historyTarget && (
          <ItemLogsModal
            itemType="epi"
            itemId={historyTarget.id}
            itemName={historyTarget.name}
            isOpen={true}
            onClose={() => setHistoryTarget(null)}
          />
        )}

        {/* Swap Requests Section */}
        {isAdmin && epiRequests.length > 0 && (
          <Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl">
            <CardHeader>
              <CardTitle className="text-lg">Solicitações de troca de EPI</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {epiRequests.map((req: any) => {
                  const status = getRequestStatus(req.status);
                  return (
                    <div key={req.id} className="flex items-start justify-between p-4 bg-[#f5f7fb] rounded-lg border border-[#e7ebf2]">
                      <div className="flex-1">
                        <p className="font-semibold text-sm">{req.reason}</p>
                        <p className="text-xs text-[#8390a7] mt-1">Técnico ID: {req.technicianId}</p>
                        {req.responseNote && (
                          <p className="text-xs text-[#17243c] mt-2 bg-white p-2 rounded border-l-2 border-[#1456d9]">
                            <span className="font-semibold">Resposta:</span> {req.responseNote}
                          </p>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        <Badge className={status.color}>{status.label}</Badge>
                        {req.status === "pending" && (
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              className="h-8 text-xs bg-green-600 hover:bg-green-700"
                              onClick={() =>
                                updateStatusMutation.mutate({ id: req.id, status: "approved" })
                              }
                            >
                              Aprovar
                            </Button>
                            <Button
                              size="sm"
                              className="h-8 text-xs bg-red-600 hover:bg-red-700"
                              onClick={() =>
                                updateStatusMutation.mutate({ id: req.id, status: "rejected" })
                              }
                            >
                              Recusar
                            </Button>
                            <Button
                              size="sm"
                              className="h-8 text-xs bg-blue-600 hover:bg-blue-700"
                              onClick={() =>
                                updateStatusMutation.mutate({ id: req.id, status: "review" })
                              }
                            >
                              Analisar
                            </Button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-4 mt-4 bg-white p-4 rounded-2xl border border-[#e7ebf2] shadow-sm">
            <p className="text-xs text-[#8390a7]">Página {page} de {totalPages} (Total: {episData?.total ?? 0} EPIs)</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setPage(p => Math.max(p - 1, 1))} disabled={page === 1}>Anterior</Button>
              <Button variant="outline" size="sm" onClick={() => setPage(p => Math.min(p + 1, totalPages))} disabled={!episData?.hasNextPage && page >= totalPages}>Próxima</Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}


function EpiPhotos({ epiId }: { epiId: number }) {
  const [fullscreenImg, setFullscreenImg] = useState<string | null>(null);
  const utils = trpc.useUtils();
  const deletePhotoMut = trpc.photos.delete.useMutation({
    onSuccess: () => {
      utils.photos.list.invalidate({ entityType: "epi", entityId: epiId });
      toast.success("Foto excluída com sucesso");
    },
    onError: (err) => toast.error(err.message || "Erro ao excluir foto"),
  });
  const { data: photos = [] } = trpc.photos.list.useQuery({ entityType: "epi", entityId: epiId });
  if (photos.length === 0) return null;
  return (
    <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-3">
      <ImageViewer src={fullscreenImg} onClose={() => setFullscreenImg(null)} />
      {photos.map((photo: any) => (
        <div key={photo.id} className="relative group rounded-xl overflow-hidden border border-[#e7ebf2] bg-white p-1">
          <div className="h-32 w-full flex items-center justify-center bg-[#f5f7fb] rounded-lg overflow-hidden cursor-pointer" onClick={() => setFullscreenImg(photo.url)} title="Clique para ver em tela cheia">
            <img src={photo.url} alt="Foto do EPI" className="max-h-full max-w-full object-contain rounded hover:scale-105 transition" loading="lazy" />
          </div>
          <button
            onClick={() => {
              if (window.confirm("Deseja realmente excluir esta foto?")) {
                deletePhotoMut.mutate({ id: photo.id });
              }
            }}
            disabled={deletePhotoMut.isPending}
            className="absolute top-2 right-2 bg-red-600/90 hover:bg-red-700 text-white p-1.5 rounded-lg shadow transition opacity-90 group-hover:opacity-100"
            title="Excluir foto"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}
