import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { TopNav } from "@/components/TopNav";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Plus, Trash2, ShieldCheck, Camera, History, Upload, Image as ImageIcon } from "lucide-react";
import { ItemLogsModal } from "@/components/ItemLogsModal";
import { StockRequestEvidence } from "@/components/StockRequestEvidence";
import { ImageViewer } from "@/components/ImageViewer";
import { useRef, useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { IMAGE_FILE_ACCEPT, processFilesForUpload } from "@/lib/imageUtils";
import { isTechnicianRole } from "@shared/userRoles";
import { ObservationFields, ObservationMessageBox, ObservationSummary } from "@/components/ObservationFields";
import { getTechnicianMessage } from "@/lib/observationUtils";

export default function EPIs() {
  const { user } = useAuth();
  const remoteManagerId = typeof window !== "undefined" ? sessionStorage.getItem("remote_manager_id") : null;
  const remoteManagerName = typeof window !== "undefined" ? sessionStorage.getItem("remote_manager_name") : null;
  const numericRemoteId = remoteManagerId ? Number(remoteManagerId) : undefined;
  const isRemote = !!numericRemoteId;

  const isAdmin = user?.role === "admin" || isRemote;
  const [page, setPage] = useState(1);
  const [searchId, setSearchId] = useState("");
  const [searchText, setSearchText] = useState("");
  const [stockFilter, setStockFilter] = useState<"Todos" | "Disponível" | "Em uso" | "Manutenção" | "Descarte">("Todos");

  const { data: settingsData } = trpc.settings.get.useQuery();
  const maxPhotosLimit = settingsData?.maxPhotosPerRequest ?? 3;

  const { data: users = [] } = trpc.users.list.useQuery(numericRemoteId ? { managerId: numericRemoteId } : undefined);
  const { data: requestsData } = trpc.requests.list.useQuery({ pageSize: 50, ...(numericRemoteId ? { managerId: numericRemoteId } : {}) });
  const requests = requestsData?.items ?? [];
  const utils = trpc.useUtils();
  const pageSize = isAdmin ? 100 : 10;
  const { data: episData, refetch: refetchEpis } = trpc.epis.list.useQuery({ page, pageSize, search: searchText || undefined, searchId: searchId || undefined, ...(numericRemoteId ? { managerId: numericRemoteId } : {}) });
  const epis = episData?.items ?? [];
  const totalPages = Math.ceil((episData?.total ?? 0) / pageSize) || 1;
  const getStockState = (epi: any) => epi.technicianId && epi.technicianId > 0 ? "Em uso" : (epi.status === "Manutenção" || epi.status === "Descarte" ? epi.status : "Disponível");
  const availableEpis = epis.filter((epi: any) => getStockState(epi) !== "Manutenção" && getStockState(epi) !== "Descarte");
  const maintenanceEpis = epis.filter((epi: any) => getStockState(epi) === "Manutenção");
  const discardedEpis = epis.filter((epi: any) => getStockState(epi) === "Descarte");
  const stockFilterOptions: Array<"Todos" | "Disponível" | "Em uso" | "Manutenção" | "Descarte"> = ["Todos", "Disponível", "Em uso", "Manutenção", "Descarte"];
  const matchesStockFilter = (epi: any) => stockFilter === "Todos" || getStockState(epi) === stockFilter;
  const visibleMaintenanceEpis = (stockFilter === "Todos" || stockFilter === "Manutenção") ? maintenanceEpis : [];
  const visibleDiscardedEpis = (stockFilter === "Todos" || stockFilter === "Descarte") ? discardedEpis : [];
  const showMainEpiGrid = stockFilter !== "Manutenção" && stockFilter !== "Descarte";
  const stockFilterCounts = stockFilterOptions.reduce<Record<string, number>>((counts, filter) => {
    counts[filter] = epis.filter((epi: any) => filter === "Todos" || getStockState(epi) === filter).length;
    return counts;
  }, {});

  const filteredEpis = availableEpis.filter((epi: any) => {
    const searchTerms = searchText.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const searchableText = `${epi.name ?? ""} ${epi.caNumber ?? ""}`.toLowerCase();
    const nameMatch = searchTerms.length === 0 || searchTerms.every((term) => searchableText.includes(term));
    const idMatch = searchId.trim() === "" || String(epi.displayId ?? "").includes(searchId.trim().replace(/^#/, ""));
    return nameMatch && idMatch && matchesStockFilter(epi);
  });

  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [showSwapDialog, setShowSwapDialog] = useState(false);
  const [selectedEpi, setSelectedEpi] = useState<any>(null);
  const [selectedTechnicianId, setSelectedTechnicianId] = useState<string>("");
  const [formData, setFormData] = useState({ name: "", caNumber: "", status: "Disponível", publicNote: "", privateNote: "" });
  const [editEpi, setEditEpi] = useState<any>(null);
  const [editForm, setEditForm] = useState({ name: "", caNumber: "", technicianId: 0, note: "", status: "Em uso", publicNote: "", privateNote: "" });
  const [obsEpi, setObsEpi] = useState<any>(null);
  const [obsText, setObsText] = useState("");
  const [obsTechnicianText, setObsTechnicianText] = useState("");
  const [obsPrivateText, setObsPrivateText] = useState("");
  const [swapReason, setSwapReason] = useState("");
  const [swapPhotoUrls, setSwapPhotoUrls] = useState<string[]>([]);
  const [deleteId, setDeleteId] = useState<number | null>(null);
  const [photoEpiId, setPhotoEpiId] = useState<number | null>(null);
  const [historyTarget, setHistoryTarget] = useState<{ id: number; name: string } | null>(null);
  const [selectedEpiTechnicians, setSelectedEpiTechnicians] = useState<Record<number, string>>({});
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const photoFileRef = useRef<HTMLInputElement>(null);

  const uploadPhotoMutation = trpc.photos.upload.useMutation({
    onSuccess: () => {
      if (photoEpiId) utils.photos.list.invalidate({ entityType: "epi", entityId: photoEpiId });
    },
    onError: (err) => toast.error(err.message),
  });

  const processAndUploadFiles = async (files: FileList | File[]) => {
    if (!photoEpiId) return;
    setIsUploading(true);
    try {
      const compressedFiles = await processFilesForUpload(files);
      toast.info(`Compactando e enviando ${compressedFiles.length} foto(s)...`);

      for (const file of compressedFiles) {
        const reader = new FileReader();
        await new Promise<void>((resolve) => {
          reader.onload = () => {
            const base64 = (reader.result as string).split(",")[1];
            uploadPhotoMutation.mutate(
              { entityType: "epi", entityId: photoEpiId, fileName: file.name, mimeType: file.type, base64 },
              {
                onSettled: () => resolve(),
              }
            );
          };
          reader.readAsDataURL(file);
        });
      }
      toast.success("Fotos compactadas e enviadas com sucesso!");
      utils.photos.list.invalidate({ entityType: "epi", entityId: photoEpiId });
      setPhotoEpiId(null);
    } catch (err: any) {
      toast.error(err?.message || "Erro ao enviar fotos.");
    } finally {
      setIsUploading(false);
    }
  };

  const handlePhotoUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!event.target.files || event.target.files.length === 0) return;
    await processAndUploadFiles(event.target.files);
    event.target.value = "";
  };

  const createEpiMutation = trpc.epis.create.useMutation({
    onSuccess: () => {
      toast.success("EPI cadastrado com sucesso");
      setShowCreateDialog(false);
      setFormData({ name: "", caNumber: "", status: "Disponível", publicNote: "", privateNote: "" });
      setSelectedTechnicianId("");
      refetchEpis();
    },
    onError: (err) => toast.error(err.message),
  });

  const updateEpiMutation = trpc.epis.update.useMutation({
    onSuccess: () => {
      toast.success("EPI atualizado com sucesso");
      setEditEpi(null);
      setObsEpi(null);
      setObsText("");
      setObsTechnicianText("");
      setObsPrivateText("");
      refetchEpis();
    },
    onError: (err) => toast.error(err.message),
  });



  const setStockStateMutation = trpc.epis.setStockState.useMutation({
    onSuccess: () => { toast.success("Estado do estoque atualizado"); refetchEpis(); },
    onError: (err) => toast.error(err.message),
  });

  const returnEpiMutation = trpc.epis.returnToTechnician.useMutation({
    onSuccess: () => { toast.success("EPI devolvido ao técnico"); refetchEpis(); },
    onError: (err) => toast.error(err.message),
  });

  const deleteEpiMutation = trpc.epis.delete.useMutation({
    onSuccess: () => {
      toast.success("EPI excluído com sucesso");
      setDeleteId(null);
      refetchEpis();
    },
    onError: (err) => toast.error(err.message),
  });

  const activeTechnicians = users.filter((u: any) => isTechnicianRole(u.role) && u.active !== false);
  const renderReturnToTechnician = (epi: any) => {
    const selectedTechnicianId = selectedEpiTechnicians[epi.id] ?? "";
    return isAdmin ? (
      <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
        <select
          value={selectedTechnicianId}
          onChange={(event) => setSelectedEpiTechnicians((current) => ({ ...current, [epi.id]: event.target.value }))}
          className="h-8 min-w-[180px] rounded-lg border border-[#dfe6f2] bg-white px-2 text-xs text-[#17243c]"
          aria-label={`Selecionar técnico para devolver ${epi.name}`}
        >
          <option value="">Selecionar técnico</option>
          {activeTechnicians.map((technician: any) => <option key={technician.id} value={String(technician.id)}>{technician.name || technician.email || `Técnico #${technician.id}`}</option>)}
        </select>
        <Button
          size="sm"
          disabled={!selectedTechnicianId || returnEpiMutation.isPending}
          className="h-8 bg-[#1456d9] hover:bg-[#0f45b0] text-white text-xs"
          onClick={() => returnEpiMutation.mutate({ id: epi.id, technicianId: Number(selectedTechnicianId), note: `Devolução pelo gestor a partir de ${getStockState(epi).toLowerCase()}.` })}
        >
          {returnEpiMutation.isPending ? "Devolvendo..." : "Devolver ao técnico"}
        </Button>
      </div>
    ) : null;
  };

  const requestSwapMutation = trpc.epis.requestSwap.useMutation({
    onSuccess: () => {
      toast.success("Solicitação enviada ao gestor com sucesso");
      setShowSwapDialog(false);
      setSwapReason("");
      setSwapPhotoUrls([]);
      setSelectedEpi(null);
      refetchEpis();
    },
    onError: (err) => toast.error(err.message),
  });

  return (
    <div className="min-h-screen bg-[#f5f7fb]">
      <TopNav />
      <div className="p-6 md:p-10 max-w-[1500px] mx-auto pb-20">
        <div className="flex items-center gap-3 mb-2">
          <div className="h-10 w-10 rounded-xl bg-[#159a78]/10 text-[#159a78] grid place-items-center"><ShieldCheck className="h-5 w-5" /></div>
          <div>
            <p className="text-[10px] font-bold tracking-[.2em] text-[#159a78] uppercase">Proteção Individual</p>
            <h1 className="text-2xl font-bold tracking-tight">Controle de EPIs</h1>
          </div>
          {isAdmin && (
            <Button onClick={() => setShowCreateDialog(true)} className="ml-auto rounded-xl bg-[#d9f36a] hover:bg-[#c6e354] text-[#10213f] gap-2 font-semibold">
              <Plus className="h-4 w-4" /> Cadastrar EPI
            </Button>
          )}
        </div>
        <p className="text-sm text-[#8390a7] mb-8 ml-[52px]">
          {isAdmin ? "Gerencie EPIs vinculados, estoque, fotos e solicitações de troca." : "Consulte seus EPIs, anexe fotos e solicite troca ou descarte."}
        </p>

        {/* Barra de pesquisa por ID, nome, CA e condição */}
        <div className="bg-white p-4 rounded-2xl border border-[#e7ebf2] shadow-sm mb-6 space-y-3">
          <div className="flex flex-wrap gap-4 items-end">
            <div className="w-full sm:w-40">
              <Label className="text-xs text-[#8390a7] mb-1 block">Pesquisar por ID</Label>
              <Input placeholder="Ex: 0" inputMode="numeric" value={searchId} onChange={e => { setSearchId(e.target.value); setPage(1); }} className="h-9 text-xs rounded-xl" />
            </div>
            <div className="flex-1 min-w-[200px]">
              <Label className="text-xs text-[#8390a7] mb-1 block">Pesquisar por nome ou CA</Label>
              <Input placeholder="Ex: Capacete ou CA..." value={searchText} onChange={e => { setSearchText(e.target.value); setPage(1); }} className="h-9 text-xs rounded-xl" />
            </div>
            {(searchId || searchText || stockFilter !== "Todos") && (
              <Button variant="ghost" size="sm" onClick={() => { setSearchId(""); setSearchText(""); setStockFilter("Todos"); setPage(1); }} className="text-xs text-[#159a78]">
                Limpar filtros
              </Button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-[#eef1f6] pt-3">
            <span className="text-xs font-semibold text-[#60708d] mr-1">Condição:</span>
            {stockFilterOptions.map((filter) => (
              <Button
                key={filter}
                type="button"
                size="sm"
                variant="outline"
                onClick={() => { setStockFilter(filter); setPage(1); }}
                className={`h-8 rounded-full px-3 text-xs transition-colors ${stockFilter === filter
                  ? "border-[#10213f] bg-[#10213f] text-white hover:bg-[#1b3155] hover:text-white"
                  : filter === "Em uso"
                    ? "border-amber-200 text-amber-800 hover:bg-amber-50"
                    : filter === "Manutenção"
                      ? "border-orange-200 text-orange-800 hover:bg-orange-50"
                      : filter === "Descarte"
                        ? "border-red-200 text-red-700 hover:bg-red-50"
                        : "border-[#dfe6f2] text-[#60708d] hover:bg-[#f5f8fc]"
                }`}
              >
                {filter} <span className="ml-1 opacity-75">({stockFilterCounts[filter] ?? 0})</span>
              </Button>
            ))}
          </div>
        </div>

        {isAdmin && (visibleMaintenanceEpis.length > 0 || visibleDiscardedEpis.length > 0) && (
          <div className="space-y-4 mb-6">
            {visibleMaintenanceEpis.length > 0 && (
              <Card className="border-0 border-l-4 border-amber-400 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl overflow-hidden">
                <CardHeader className="bg-amber-50/70 pb-3"><CardTitle className="text-base text-amber-900">Manutenção <span className="text-sm font-normal text-amber-700">({maintenanceEpis.length})</span></CardTitle><p className="text-xs text-amber-800/80">EPIs retirados do estoque disponível e aguardando reparo.</p></CardHeader>
                <CardContent className="p-4 space-y-3">
                  {visibleMaintenanceEpis.map((epi: any) => (
                    <div key={epi.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white p-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-sm text-[#10213f]">{epi.name} <span className="text-[10px] text-[#8390a7]">ID #{epi.displayId ?? 0}</span></p>
                        <p className="text-xs text-[#60708d]">
                          {epi.lastTechnicianName ? `Técnico anterior: ${epi.lastTechnicianName}` : "Sem técnico vinculado"}
                        </p>
                        {epi.note && <p className="text-xs text-[#d38b13] font-medium mt-0.5">Observação do estoque: {epi.note.split("\n").pop()}</p>}
                        <StockRequestEvidence request={epi.stockRequest} />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {renderReturnToTechnician(epi)}
                        <Button size="sm" className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white text-xs" onClick={() => setStockStateMutation.mutate({ id: epi.id, state: "Disponível" })}>Retornar ao disponível</Button>
                        <Button size="sm" variant="outline" className="h-8 border-red-200 text-red-700 hover:bg-red-50 text-xs" onClick={() => setStockStateMutation.mutate({ id: epi.id, state: "Descarte" })}>Mover para descarte</Button>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
            {visibleDiscardedEpis.length > 0 && (
              <Card className="border-0 border-l-4 border-red-500 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl overflow-hidden">
                <CardHeader className="bg-red-50/70 pb-3"><CardTitle className="text-base text-red-900">Descarte <span className="text-sm font-normal text-red-700">({discardedEpis.length})</span></CardTitle><p className="text-xs text-red-800/80">EPIs retirados da disponibilidade e separados para descarte.</p></CardHeader>
                <CardContent className="p-4 space-y-3">
                  {visibleDiscardedEpis.map((epi: any) => (
                    <div key={epi.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-red-200 bg-white p-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-sm text-[#10213f]">{epi.name} <span className="text-[10px] text-[#8390a7]">ID #{epi.displayId ?? 0}</span></p>
                        <p className="text-xs text-[#60708d]">Sem técnico vinculado</p>
                        {epi.note && <p className="text-xs text-[#c64b68] font-medium mt-0.5">Observação do estoque: {epi.note.split("\n").pop()}</p>}
                        <StockRequestEvidence request={epi.stockRequest} />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {renderReturnToTechnician(epi)}
                        <Button size="sm" className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white text-xs" onClick={() => setStockStateMutation.mutate({ id: epi.id, state: "Disponível" })}>Retornar ao disponível</Button>
                        <Button size="sm" variant="outline" className="h-8 border-amber-200 text-amber-700 hover:bg-amber-50 text-xs" onClick={() => setStockStateMutation.mutate({ id: epi.id, state: "Manutenção" })}>Mover para manutenção</Button>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {showMainEpiGrid && (filteredEpis.length === 0 ? (
          <Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl">
            <CardContent className="py-16 text-center">
              <ShieldCheck className="h-12 w-12 mx-auto text-[#c8d1e0] mb-4" />
              <p className="font-semibold text-gray-700">Nenhum EPI encontrado</p>
              <p className="text-xs text-[#8390a7] mt-1">Cadastre um novo EPI ou ajuste sua busca.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredEpis.map((epi: any) => {
              const tech = users.find((u: any) => u.id === epi.technicianId);
              const isAssigned = Boolean(epi.technicianId && epi.technicianId > 0);
              return (
                <Card key={epi.id} className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl overflow-hidden flex flex-col justify-between">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="text-xs font-bold text-[#8390a7]">ID: #{epi.displayId ?? 0} {epi.caNumber ? `· CA: ${epi.caNumber}` : ""}</span>
                        <CardTitle className="text-lg font-bold text-[#10213f] mt-0.5">{epi.name}</CardTitle>
                      </div>
                      <Badge className={`rounded-full text-[11px] font-semibold ${getStockState(epi) === "Em uso" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
                        {getStockState(epi) === "Em uso" ? "Em uso" : "Disponível"}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4 pt-0">
                    <div className="bg-[#f5f7fb] rounded-xl p-3 text-xs space-y-1">
                      <p><span className="text-[#8390a7]">Técnico responsável:</span> <strong>{tech ? tech.name : "Nenhum (No estoque)"}</strong></p>
                      <p><span className="text-[#8390a7]">Atualizado em:</span> {new Date(epi.updatedAt || epi.createdAt).toLocaleDateString("pt-BR")}</p>
                    </div>
                    <ObservationSummary publicNote={epi.publicNote} technicianNote={epi.technicianNote} privateNote={epi.privateNote} legacyNote={epi.note} canViewPrivate={isAdmin} />

                    <EpiPhotos
                      epiId={epi.id}
                      onTriggerUpload={(id) => {
                        setPhotoEpiId(id);
                        photoFileRef.current?.click();
                      }}
                      onFilesDropped={async (files) => {
                        setPhotoEpiId(epi.id);
                        await processAndUploadFiles(files);
                      }}
                      isUploading={isUploading}
                      isDragging={isDragging}
                      setIsDragging={setIsDragging}
                    />

                    <div className="flex flex-wrap gap-2 pt-2 border-t border-[#e7ebf2]">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setPhotoEpiId(epi.id);
                          photoFileRef.current?.click();
                        }}
                        className="rounded-xl text-xs flex-1 text-[#159a78] border-[#159a78]/30 hover:bg-[#159a78]/10"
                        title="Adicionar fotos (múltiplas ou arrastar)"
                      >
                        <Camera className="h-3.5 w-3.5 mr-1.5" /> Fotos
                      </Button>

                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setHistoryTarget({ id: epi.id, name: epi.name })}
                        className="rounded-xl text-xs text-[#8390a7] px-2"
                        title="Histórico de movimentações"
                      >
                        <History className="h-3.5 w-3.5" />
                      </Button>

                      {!isAdmin && isAssigned && user?.id === epi.technicianId && (
                        <Button
                          size="sm"
                          onClick={() => {
                            setSelectedEpi(epi);
                            setShowSwapDialog(true);
                          }}
                          className="rounded-xl text-xs bg-[#d38b13] hover:bg-[#b87710] text-white w-full"
                        >
                          Solicitar Troca / Descarte
                        </Button>
                      )}

                      {isAdmin && (
                        <div className="flex flex-wrap items-center gap-1 ml-auto">
                          <Button size="sm" variant="outline" className="rounded-xl text-[10px] h-8 px-2 text-amber-700 border-amber-200 hover:bg-amber-50" onClick={() => setStockStateMutation.mutate({ id: epi.id, state: "Manutenção" })}>Manutenção</Button>
                          <Button size="sm" variant="outline" className="rounded-xl text-[10px] h-8 px-2 text-red-700 border-red-200 hover:bg-red-50" onClick={() => setStockStateMutation.mutate({ id: epi.id, state: "Descarte" })}>Descarte</Button>
                          <Button
                            size="sm"
                            variant="outline"
                  onClick={() => {
                    setEditEpi(epi);
                    setEditForm({ name: epi.name, caNumber: epi.caNumber || "", technicianId: epi.technicianId || 0, note: epi.note || "", status: epi.status, publicNote: epi.publicNote || epi.note || "", privateNote: epi.privateNote || "" });
                  }}
                            className="rounded-xl text-xs h-8 px-2.5 text-[#1456d9] border-[#1456d9]/30 hover:bg-[#1456d9]/10"
                            title="Editar / Vincular Técnico"
                          >
                            Editar
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setObsEpi(epi);
                              setObsText(epi.publicNote || epi.note || "");
                              setObsTechnicianText(getTechnicianMessage(epi.technicianNote));
                              setObsPrivateText(epi.privateNote || "");
                            }}
                            className="rounded-xl text-xs h-8 px-2.5 text-[#8390a7] border-[#e7ebf2] hover:bg-gray-100"
                            title="Adicionar observação"
                          >
                            Obs
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              if (window.confirm(`Deseja realmente excluir o EPI #${epi.id}?`)) {
                                deleteEpiMutation.mutate({ id: epi.id });
                              }
                            }}
                            className="rounded-xl text-xs text-red-600 hover:bg-red-50 h-8 w-8 p-0"
                            title="Excluir EPI"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        ))}

        {/* Paginação */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between mt-6 px-2">
            <p className="text-xs text-[#8390a7]">Página {page} de {totalPages}</p>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(p => Math.max(1, p - 1))} className="rounded-xl text-xs">Anterior</Button>
              <Button size="sm" variant="outline" disabled={page >= totalPages} onClick={() => setPage(p => p + 1)} className="rounded-xl text-xs">Próxima</Button>
            </div>
          </div>
        )}

        <input ref={photoFileRef} type="file" accept={IMAGE_FILE_ACCEPT} multiple className="hidden" onChange={handlePhotoUpload} />

        {/* Modal: Histórico de movimentações */}
        {historyTarget && (
          <ItemLogsModal isOpen={true} onClose={() => setHistoryTarget(null)} itemType="epi" itemId={historyTarget.id} itemName={historyTarget.name} />
        )}

        {/* Modal Cadastrar EPI */}
        <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
          <DialogContent className="sm:max-w-md rounded-2xl">
            <DialogHeader><DialogTitle>Cadastrar novo EPI</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-2">
              <div>
                <Label>Nome do EPI</Label>
                <Input className="mt-1" value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} placeholder="Ex: Capacete de Segurança" />
              </div>
              <div>
                <Label>Número do CA (Certificado de Aprovação)</Label>
                <Input className="mt-1" value={formData.caNumber} onChange={e => setFormData({ ...formData, caNumber: e.target.value })} placeholder="Ex: CA 12345" />
              </div>
              <div>
                <Label>Vincular a Técnico (Opcional)</Label>
                <Select value={selectedTechnicianId} onValueChange={setSelectedTechnicianId}>
                  <SelectTrigger className="mt-1"><SelectValue placeholder="Selecione o técnico..." /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">Nenhum (No estoque)</SelectItem>
                    {users.map((u: any) => (<SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>))}
                  </SelectContent>
                </Select>
              </div>
              <ObservationFields publicValue={formData.publicNote} privateValue={formData.privateNote} onPublicChange={(publicNote) => setFormData({ ...formData, publicNote })} onPrivateChange={(privateNote) => setFormData({ ...formData, privateNote })} showPrivate={isAdmin} />
              <Button onClick={() => createEpiMutation.mutate({ name: formData.name, caNumber: formData.caNumber, status: formData.status, technicianId: selectedTechnicianId && selectedTechnicianId !== "0" ? Number(selectedTechnicianId) : undefined, publicNote: formData.publicNote || undefined, privateNote: formData.privateNote || undefined })} disabled={!formData.name.trim() || createEpiMutation.isPending} className="w-full rounded-xl bg-[#159a78] hover:bg-[#117a5f] text-white font-semibold">
                {createEpiMutation.isPending ? "Cadastrando..." : "Cadastrar EPI"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Modal Solicitar Troca / Descarte */}
        <Dialog open={showSwapDialog} onOpenChange={(open) => { if (!open) { setShowSwapDialog(false); setSwapReason(""); setSwapPhotoUrls([]); } }}>
          <DialogContent className="sm:max-w-md rounded-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>Solicitar Troca / Manutenção — {selectedEpi?.name}</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-2">
              <div>
                <Label>Motivo da solicitação</Label>
                <Textarea className="mt-1" value={swapReason} onChange={e => setSwapReason(e.target.value)} placeholder="Descreva o motivo (ex: danificado, vencido, rasgado...)" rows={3} />
              </div>
              <div>
                <Label className="flex items-center justify-between">
                  <span>Fotos do item (máximo {maxPhotosLimit}, pelo menos 1 obrigatória) <span className="text-red-500">*</span></span>
                  <span className="text-xs text-[#8390a7] font-medium">{swapPhotoUrls.length}/{maxPhotosLimit} fotos</span>
                </Label>
                <div className="mt-1">
                  <Input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={swapPhotoUrls.length >= maxPhotosLimit}
                    onChange={async (e) => {
                      const files = Array.from(e.target.files || []);
                      if (files.length === 0 || !selectedEpi) return;
                      const remainingSlots = maxPhotosLimit - swapPhotoUrls.length;
                      const filesToProcess = files.slice(0, remainingSlots);
                      if (files.length > remainingSlots) {
                        toast.error(`O limite máximo configurado é de ${maxPhotosLimit} fotos por solicitação.`);
                      }
                      setIsUploading(true);
                      for (const file of filesToProcess) {
                        try {
                          const base64 = await new Promise<string>((resolve, reject) => {
                            const reader = new FileReader();
                            reader.onload = () => resolve(reader.result as string);
                            reader.onerror = reject;
                            reader.readAsDataURL(file);
                          });
                          const base64Data = base64.includes(",") ? base64.split(",")[1] : base64;
                          const res = await uploadPhotoMutation.mutateAsync({ entityType: "epi", entityId: selectedEpi.id, fileName: file.name, mimeType: file.type || "image/jpeg", base64: base64Data, caption: "Foto para solicitação de troca" });
                          if (res?.url) {
                            setSwapPhotoUrls(prev => [...prev, res.url].slice(0, maxPhotosLimit));
                          }
                        } catch (err: any) {
                          toast.error(err.message || "Erro ao enviar foto");
                        }
                      }
                      setIsUploading(false);
                      toast.success("Foto(s) anexada(s) com sucesso!");
                    }}
                  />
                </div>
                {swapPhotoUrls.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {swapPhotoUrls.map((url, idx) => (
                      <div key={idx} className="relative w-20 h-20 rounded-lg overflow-hidden border border-[#dfe6f2] group">
                        <img src={url} alt={`Foto ${idx + 1}`} className="h-full w-full object-cover" loading="lazy" decoding="async" width={80} height={80} />
                        <button
                          type="button"
                          onClick={() => setSwapPhotoUrls(prev => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1 right-1 bg-red-600 text-white rounded-full p-0.5 text-[10px] w-5 h-5 flex items-center justify-center opacity-80 hover:opacity-100"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <Button onClick={() => selectedEpi && requestSwapMutation.mutate({ epiId: selectedEpi.id, reason: `${swapReason}${swapPhotoUrls.map(u => ` [Foto: ${u}]`).join("")}` })} disabled={!swapReason.trim() || swapPhotoUrls.length === 0 || requestSwapMutation.isPending || isUploading} className="w-full rounded-xl bg-[#d38b13] hover:bg-[#b87710] text-white font-semibold">
                {isUploading ? "Enviando fotos..." : requestSwapMutation.isPending ? "Enviando..." : "Enviar solicitação"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Modal Editar EPI / Vincular / Desvincular */}
        <Dialog open={editEpi !== null} onOpenChange={() => setEditEpi(null)}>
          <DialogContent className="sm:max-w-md rounded-2xl">
            <DialogHeader><DialogTitle>Editar EPI #{editEpi?.id}</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-2">
              {isAdmin && (
                <div>
                  <Label>Técnico responsável (Vincular / Desvincular)</Label>
                  <Select value={String(editForm.technicianId)} onValueChange={val => setEditForm(f => ({ ...f, technicianId: Number(val) }))}>
                    <SelectTrigger className="mt-1"><SelectValue placeholder="Selecione o técnico..." /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">Nenhum (No estoque)</SelectItem>
                      {users.map((u: any) => (<SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>))}
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div>
                <Label>Nome do EPI</Label>
                <Input className="mt-1" value={editForm.name} onChange={e => setEditForm({ ...editForm, name: e.target.value })} />
              </div>
              <div>
                <Label>Número do CA (Certificado de Aprovação)</Label>
                <Input className="mt-1" value={editForm.caNumber} onChange={e => setEditForm({ ...editForm, caNumber: e.target.value })} placeholder="Ex: CA 12345" />
              </div>
              <div>
                <Label>Estado do estoque</Label>
                <Select value={editForm.status} onValueChange={status => setEditForm(f => ({ ...f, status }))}>
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Disponível">Disponível</SelectItem>
                    <SelectItem value="Em uso">Em uso</SelectItem>
                    <SelectItem value="Manutenção">Manutenção</SelectItem>
                    <SelectItem value="Descarte">Descarte</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <ObservationFields publicValue={editForm.publicNote} privateValue={editForm.privateNote} onPublicChange={(publicNote) => setEditForm({ ...editForm, publicNote })} onPrivateChange={(privateNote) => setEditForm({ ...editForm, privateNote })} showPrivate={isAdmin} />
              <Button onClick={() => editEpi && updateEpiMutation.mutate({ id: editEpi.id, name: editForm.name, caNumber: editForm.caNumber, technicianId: editForm.technicianId, note: editForm.note, publicNote: editForm.publicNote || undefined, privateNote: editForm.privateNote || undefined, status: editForm.technicianId > 0 ? "Em uso" : editForm.status })} disabled={updateEpiMutation.isPending} className="w-full rounded-xl bg-[#1456d9] hover:bg-[#0f45b0] text-white font-semibold">
                {updateEpiMutation.isPending ? "Salvando..." : "Salvar alterações"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Modal Adicionar Observação */}
        <Dialog open={obsEpi !== null} onOpenChange={() => setObsEpi(null)}>
          <DialogContent className="sm:max-w-md rounded-2xl">
            <DialogHeader><DialogTitle>Observação — {obsEpi?.name}</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-2">
              {isAdmin ? (
                <div className="space-y-3">
                  <ObservationMessageBox label="Observação do gestor" value={obsText} onChange={setObsText} placeholder="Registre uma observação visível para a equipe..." helperText="Esta mensagem ficará visível para os utilizadores autorizados da equipe." tone="manager" showPrivate privateValue={obsPrivateText} onPrivateChange={setObsPrivateText} />
                  <ObservationMessageBox label="Observação do técnico" value={getTechnicianMessage(obsTechnicianText)} readOnly placeholder="Nenhuma observação do técnico registrada." helperText="A mensagem registrada pelo técnico aparece aqui somente para consulta." tone="technician" />
                </div>
              ) : (
                <div className="space-y-3">
                  <ObservationMessageBox label="Observação do gestor" value={obsText} readOnly placeholder="Nenhuma observação do gestor registrada." helperText="Esta mensagem foi deixada pelo gestor e é visível para a equipe." tone="manager" />
                  <ObservationMessageBox label="Observação do técnico" value={obsTechnicianText} onChange={setObsTechnicianText} placeholder="Registre uma observação sobre este EPI..." helperText="Sua mensagem aparecerá abaixo da observação do gestor." tone="technician" />
                </div>
              )}
              <Button onClick={() => obsEpi && (isAdmin ? updateEpiMutation.mutate({ id: obsEpi.id, note: obsText, publicNote: obsText, privateNote: obsPrivateText }) : updateEpiMutation.mutate({ id: obsEpi.id, technicianNote: obsTechnicianText }))} disabled={(!obsText.trim() && !obsPrivateText.trim() && !obsTechnicianText.trim()) || updateEpiMutation.isPending} className="w-full rounded-xl bg-[#1456d9] hover:bg-[#0f45b0] text-white font-semibold">
                {updateEpiMutation.isPending ? "Enviando..." : "Salvar observação"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}

function EpiPhotos({
  epiId,
  onTriggerUpload,
  onFilesDropped,
  isUploading,
  isDragging,
  setIsDragging,
}: {
  epiId: number;
  onTriggerUpload: (id: number) => void;
  onFilesDropped: (files: FileList | File[]) => void;
  isUploading: boolean;
  isDragging: boolean;
  setIsDragging: (val: boolean) => void;
}) {
  const { user } = useAuth();
  const isTechnician = isTechnicianRole(user?.role);
  const [fullscreenIndex, setFullscreenIndex] = useState<number | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const utils = trpc.useUtils();
  const deletePhotoMut = trpc.photos.delete.useMutation({
    onSuccess: () => {
      utils.photos.list.invalidate({ entityType: "epi", entityId: epiId });
      toast.success("Foto excluída com sucesso");
    },
    onError: (err) => toast.error(err.message || "Erro ao excluir foto"),
  });
  const { data: photos = [] } = trpc.photos.list.useQuery({ entityType: "epi", entityId: epiId }, {
    enabled: isTechnician || isExpanded,
    staleTime: 60_000,
  });
  const normalizeUrl = (url: string) => {
    if (!url) return "";
    if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:")) return url;
    if (url.startsWith("/manus-storage/")) return url;
    if (url.startsWith("storage/")) return "/" + url;
    return "/manus-storage/" + url.replace(/^\/+/, "");
  };
  const photoUrls = photos.map((p: any) => normalizeUrl(p.url));
  const photoCaptions = photos.map((p: any) => p.caption || "");
  const openPhotoSection = () => setIsExpanded(true);
  const openPhotoUpload = () => {
    setIsExpanded(true);
    onTriggerUpload(epiId);
  };

  const updateCaptionMut = trpc.photos.updateCaption.useMutation({
    onSuccess: () => {
      utils.photos.list.invalidate({ entityType: "epi", entityId: epiId });
      toast.success("Legenda atualizada!");
    },
    onError: (err) => toast.error(err.message || "Erro ao atualizar legenda"),
  });

  const [editingId, setEditingId] = useState<number | null>(null);
  const [captionText, setCaptionText] = useState("");

  if (isTechnician) {
    return (
      <div className="space-y-3">
        <div
          onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={async (e) => {
            e.preventDefault();
            setIsDragging(false);
            if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
              await onFilesDropped(e.dataTransfer.files);
            }
          }}
          onClick={() => onTriggerUpload(epiId)}
          className={`border-2 border-dashed rounded-xl p-3 text-center cursor-pointer transition ${
            isDragging ? "border-[#159a78] bg-[#159a78]/15" : "border-[#e7ebf2] bg-[#f9fafc] hover:border-[#159a78]/40"
          }`}
        >
          <ImageIcon className="h-5 w-5 mx-auto text-[#8390a7] mb-1" />
          <p className="text-[11px] font-medium text-gray-600">Arraste fotos ou clique para enviar</p>
          {isUploading && <p className="text-[10px] text-[#159a78] animate-pulse mt-0.5">Compactando...</p>}
        </div>

        {photos.length > 0 && (
          <div className="space-y-2">
            <p className="text-[11px] font-bold text-[#8390a7] uppercase">Fotos enviadas ({photos.length})</p>
            {photos.map((photo: any) => {
              const fileName = photo.url ? photo.url.split("/").pop() || "foto_enviada.png" : "foto_enviada.png";
              return (
                <div key={photo.id} className="p-2.5 rounded-xl border border-[#e7ebf2] bg-white text-xs text-[#17243c] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="truncate font-medium">{fileName}</span>
                    <button
                      onClick={() => {
                        if (window.confirm("Deseja realmente excluir esta foto?")) {
                          deletePhotoMut.mutate({ id: photo.id });
                        }
                      }}
                      disabled={deletePhotoMut.isPending}
                      className="text-red-600 hover:text-red-800 text-[11px] font-medium ml-2"
                    >
                      Excluir
                    </button>
                  </div>
                  <div className="pt-1 border-t border-slate-100 flex items-center gap-1.5">
                    <input
                      type="text"
                      defaultValue={photo.caption || ""}
                      placeholder="Adicionar legenda à foto..."
                      className="w-full text-[11px] px-2 py-1 rounded-lg border border-[#e7ebf2] bg-[#f9fafc] text-[#17243c]"
                      onBlur={(e) => {
                        if (e.target.value !== (photo.caption || "")) {
                          updateCaptionMut.mutate({ id: photo.id, caption: e.target.value });
                        }
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {fullscreenIndex !== null && (
        <ImageViewer
          src={photoUrls[fullscreenIndex]}
          images={photoUrls}
          captions={photoCaptions}
          currentIndex={fullscreenIndex}
          onClose={() => setFullscreenIndex(null)}
          onNavigate={(idx) => setFullscreenIndex(idx)}
        />
      )}

      {/* Dropzone mini para cada EPI */}
      <div
        onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={async (e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
            setIsExpanded(true);
            await onFilesDropped(e.dataTransfer.files);
          }
        }}
        onClick={openPhotoUpload}
        className={`border-2 border-dashed rounded-xl p-3 text-center cursor-pointer transition ${
          isDragging ? "border-[#159a78] bg-[#159a78]/15" : "border-[#e7ebf2] bg-[#f9fafc] hover:border-[#159a78]/40"
        }`}
      >
        <ImageIcon className="h-5 w-5 mx-auto text-[#8390a7] mb-1" />
        <p className="text-[11px] font-medium text-gray-600">Arraste fotos ou clique para enviar</p>
        {isUploading && <p className="text-[10px] text-[#159a78] animate-pulse mt-0.5">Compactando...</p>}
      </div>

      {!isExpanded && (
        <Button type="button" variant="outline" size="sm" onClick={openPhotoSection} className="w-full rounded-xl border-[#dfe6f2] text-xs text-[#1456d9]">
          Carregar fotos deste EPI
        </Button>
      )}

      {photos.length > 0 && (
        <div className="grid grid-cols-1 gap-3">
          {photos.map((photo: any, idx: number) => (
            <div key={photo.id} className="relative group rounded-xl overflow-hidden border border-[#e7ebf2] bg-white p-2">
              <div className="h-32 w-full flex items-center justify-center bg-[#f5f7fb] rounded-lg overflow-hidden cursor-pointer mb-2" onClick={() => setFullscreenIndex(idx)} title="Clique para ver em tela cheia">
                <img src={normalizeUrl(photo.url)} alt="Foto do EPI" className="max-h-full max-w-full object-contain rounded hover:scale-105 transition bg-white" loading="lazy" decoding="async" width={320} height={128} />
              </div>

              {editingId === photo.id ? (
                <div className="space-y-1.5 mt-1">
                  <input
                    type="text"
                    value={captionText}
                    onChange={(e) => setCaptionText(e.target.value)}
                    placeholder="Adicione uma legenda..."
                    className="w-full text-xs px-2 py-1 border rounded-md"
                  />
                  <div className="flex justify-end gap-1">
                    <Button size="sm" variant="ghost" className="h-6 text-[10px] px-1.5" onClick={() => setEditingId(null)}>Cancelar</Button>
                    <Button size="sm" className="h-6 text-[10px] bg-[#1456d9] text-white px-2" onClick={() => {
                      updateCaptionMut.mutate({ id: photo.id, caption: captionText });
                      setEditingId(null);
                    }}>Salvar</Button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between text-[11px] mt-1 px-1">
                  <span className="text-gray-600 truncate flex-1 italic" title={photo.caption || "Sem legenda"}>
                    {photo.caption ? `💬 ${photo.caption}` : "💬 Sem legenda"}
                  </span>
                  <button
                    onClick={() => {
                      setEditingId(photo.id);
                      setCaptionText(photo.caption || "");
                    }}
                    className="text-[#1456d9] hover:underline ml-1 font-medium shrink-0"
                  >
                    {photo.caption ? "Editar" : "Legenda"}
                  </button>
                </div>
              )}

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  if (window.confirm("Deseja realmente excluir esta foto?")) {
                    deletePhotoMut.mutate({ id: photo.id });
                  }
                }}
                disabled={deletePhotoMut.isPending}
                className="absolute top-3 right-3 bg-red-600/90 hover:bg-red-700 text-white p-1.5 rounded-lg shadow transition opacity-90 group-hover:opacity-100"
                title="Excluir foto"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
