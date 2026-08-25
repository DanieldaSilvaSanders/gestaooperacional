import { useAuth } from "@/_core/hooks/useAuth";
import { TopNav } from "@/components/TopNav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { ImageViewer } from "@/components/ImageViewer";
import { getImageFileName, IMAGE_FILE_ACCEPT, processFilesForUpload } from "@/lib/imageUtils";
import { toast } from "sonner";
import { AlertCircle, CheckCircle2, Clock3, FileText, Filter, Loader2, Pencil, Trash2, Upload, XCircle } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { isTechnicianRole } from "@shared/userRoles";

type StatusFilter = "all" | "pending" | "review" | "approved" | "rejected";
type TypeFilter = "all" | "maintenance" | "oncall" | "epi" | "tool";

const statusLabels: Record<Exclude<StatusFilter, "all">, string> = {
  pending: "Pendente",
  review: "Em análise",
  approved: "Concluída",
  rejected: "Recusada",
};

const typeLabels: Record<Exclude<TypeFilter, "all">, string> = {
  maintenance: "Manutenção",
  oncall: "Sobreaviso",
  epi: "EPI",
  tool: "Ferramenta",
};

function getTypeLabel(type: string) {
  return typeLabels[type as Exclude<TypeFilter, "all">] || type;
}

function getStatusLabel(status: string) {
  return statusLabels[status as Exclude<StatusFilter, "all">] || status;
}

function getStatusClass(status: string) {
  switch (status) {
    case "pending":
      return "bg-amber-100 text-amber-800 border-amber-200";
    case "review":
      return "bg-blue-100 text-blue-800 border-blue-200";
    case "approved":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    case "rejected":
      return "bg-red-100 text-red-800 border-red-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

function getTypeClass(type: string) {
  switch (type) {
    case "epi":
      return "bg-green-100 text-green-800 border-green-200";
    case "tool":
      return "bg-purple-100 text-purple-800 border-purple-200";
    case "maintenance":
      return "bg-blue-100 text-blue-800 border-blue-200";
    case "oncall":
      return "bg-orange-100 text-orange-800 border-orange-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

function formatDate(value: Date | string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString("pt-BR");
}

function normalizeRequestPhotoUrl(value: string | null | undefined) {
  if (!value) return "";
  const url = value.trim();
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:")) return url;
  if (url.startsWith("/manus-storage/")) return url;
  if (url.startsWith("manus-storage/")) return `/${url}`;
  if (url.startsWith("storage/")) return `/${url}`;
  return `/manus-storage/${url.replace(/^\/+/, "")}`;
}

function extractReason(reason: string | null | undefined) {
  const raw = reason || "Sem descrição informada.";
  const matches = Array.from(raw.matchAll(/\[Foto:\s*([^\]]+)\]/g)) as RegExpExecArray[];
  const photos = matches.map((match) => normalizeRequestPhotoUrl(match[1])).filter(Boolean);
  const cleanReason = raw.replace(/\[Foto:\s*[^\]]+\]/g, "").trim();
  return { reason: cleanReason || "Sem descrição informada.", photos };
}

function getItemLabel(request: any) {
  if (request.epiName) return `EPI — ${request.epiName}`;
  if (request.toolName) return `Ferramenta — ${request.toolName}`;
  if (request.vehicleModel) return `Veículo — ${request.vehicleModel}${request.vehiclePlate ? ` (${request.vehiclePlate})` : ""}`;
  if (request.maintLocation) return `Manutenção — ${request.maintLocation}`;
  if (request.type === "oncall") return request.targetDate ? `Sobreaviso — ${formatDate(request.targetDate)}` : "Sobreaviso";
  return "Solicitação geral";
}

function getResolutionLabel(request: any) {
  if (request.resolutionDestination === "manutencao") return "Enviado para Manutenção";
  if (request.resolutionDestination === "descarte") return "Enviado para Descarte";
  if (request.status === "approved") return "Aprovado / Concluído";
  if (request.status === "rejected") return "Recusado / Encerrado";
  return "Processado";
}

function Timeline({ request }: { request: any }) {
  return (
    <div className="rounded-xl border border-[#e7ebf2] bg-[#f8fafd] p-3 sm:p-4">
      <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.16em] text-[#10213f]">Linha do tempo de execução</p>
      <div className="space-y-2 text-xs text-[#42526e]">
        {request.createdAt && (
          <div className="flex items-start gap-2">
            <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blue-500" />
            <span><strong className="text-[#10213f]">Criado:</strong> {formatDate(request.createdAt)}</span>
          </div>
        )}
        {request.reviewedAt && (
          <div className="flex items-start gap-2">
            <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-amber-500" />
            <span><strong className="text-[#10213f]">Em análise:</strong> {formatDate(request.reviewedAt)}</span>
          </div>
        )}
        {request.resolvedAt && (
          <div className="flex items-start gap-2">
            <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-emerald-500" />
            <span><strong className="text-[#10213f]">{getResolutionLabel(request)}:</strong> {formatDate(request.resolvedAt)}</span>
          </div>
        )}
        {request.returnedAt && (
          <div className="flex items-start gap-2">
            <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-purple-500" />
            <span><strong className="text-[#10213f]">Retornado ao técnico:</strong> {formatDate(request.returnedAt)}</span>
          </div>
        )}
        {!request.reviewedAt && !request.resolvedAt && request.status === "pending" && (
          <div className="flex items-start gap-2 text-amber-700">
            <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-amber-500" />
            <span>Aguardando análise do gestor.</span>
          </div>
        )}
        {request.status === "review" && !request.resolvedAt && (
          <div className="flex items-start gap-2 text-blue-700">
            <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blue-500" />
            <span>O gestor está avaliando esta solicitação.</span>
          </div>
        )}
      </div>
    </div>
  );
}

function requestPhotoEntityType(request: any): "epi" | "tool" | null {
  const itemType = request?.itemType ?? request?.type;
  return itemType === "epi" || itemType === "tool" ? itemType : null;
}

function readFileAsBase64(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || "").split(",")[1] || "");
    reader.onerror = () => reject(new Error(`Não foi possível ler ${file.name}.`));
    reader.readAsDataURL(file);
  });
}

function RequestEditDialog({
  request,
  maxPhotos,
  open,
  onOpenChange,
  onSaved,
}: {
  request: any | null;
  maxPhotos: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => Promise<void> | void;
}) {
  const updateMutation = trpc.requests.update.useMutation({
    onSuccess: async () => {
      await onSaved();
      toast.success("Solicitação atualizada com sucesso.");
      onOpenChange(false);
    },
    onError: (error) => toast.error(error.message || "Não foi possível atualizar a solicitação."),
  });
  const uploadMutation = trpc.photos.upload.useMutation();
  const [reason, setReason] = useState("");
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [failedPhotoIndexes, setFailedPhotoIndexes] = useState<Set<number>>(new Set());
  const fileInputRef = useRef<HTMLInputElement>(null);
  const entityType = requestPhotoEntityType(request);
  const canAttachPhotos = Boolean(entityType && request?.itemId);

  useEffect(() => {
    if (!open || !request) return;
    const extracted = extractReason(request.reason);
    setReason(extracted.reason === "Sem descrição informada." ? "" : extracted.reason);
    setPhotoUrls(extracted.photos);
    setFailedPhotoIndexes(new Set());
    setIsUploading(false);
  }, [open, request]);

  const handleFiles = async (files: FileList | File[]) => {
    if (!request || !entityType || !request.itemId) return;
    const availableSlots = maxPhotos - photoUrls.length;
    if (availableSlots <= 0) {
      toast.error(`O limite máximo configurado é de ${maxPhotos} fotos por solicitação.`);
      return;
    }

    const selectedFiles = Array.from(files);
    const processedFiles = await processFilesForUpload(selectedFiles.slice(0, availableSlots));
    if (selectedFiles.length > availableSlots) {
      toast.error(`O limite máximo configurado é de ${maxPhotos} fotos por solicitação.`);
    }
    if (processedFiles.length === 0) {
      toast.error("Selecione arquivos de imagem válidos.");
      return;
    }

    setIsUploading(true);
    try {
      const uploadedUrls: string[] = [];
      for (const file of processedFiles) {
        const base64 = await readFileAsBase64(file);
        const result = await uploadMutation.mutateAsync({
          entityType,
          entityId: Number(request.itemId),
          fileName: file.name,
          mimeType: file.type || "image/jpeg",
          base64,
          caption: `Foto da solicitação #${request.id}`,
        });
        if (result?.url) uploadedUrls.push(normalizeRequestPhotoUrl(result.url));
      }
      setPhotoUrls((current) => [...current, ...uploadedUrls].slice(0, maxPhotos));
      toast.success(`${uploadedUrls.length} foto(s) anexada(s).`);
    } catch (error: any) {
      toast.error(error?.message || "Não foi possível anexar as fotos.");
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSubmit = () => {
    if (!request || !reason.trim()) {
      toast.error("Informe o motivo da solicitação.");
      return;
    }
    updateMutation.mutate({ id: request.id, reason: reason.trim(), photoUrls });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto rounded-2xl sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Editar solicitação #{request?.id}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs leading-5 text-blue-800">
            A edição fica disponível somente enquanto o gestor ainda não iniciou a análise. O tipo e o item solicitado permanecem os mesmos.
          </div>
          <div className="space-y-2">
            <Label htmlFor="request-edit-reason">Motivo da solicitação</Label>
            <Textarea
              id="request-edit-reason"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              placeholder="Descreva o que precisa ser corrigido..."
              rows={4}
              className="rounded-xl border-[#dfe6f2]"
            />
          </div>
          <div className="space-y-2">
            <Label className="flex items-center justify-between gap-3">
              <span>Fotos anexadas</span>
              <span className="text-xs font-medium text-[#60708d]">{photoUrls.length}/{maxPhotos}</span>
            </Label>
            {canAttachPhotos ? (
              <>
                <Input
                  ref={fileInputRef}
                  type="file"
                  accept={IMAGE_FILE_ACCEPT}
                  multiple
                  disabled={isUploading || photoUrls.length >= maxPhotos}
                  onChange={(event) => void handleFiles(event.target.files || [])}
                  className="rounded-xl border-[#dfe6f2] file:mr-3 file:rounded-lg file:border-0 file:bg-[#e9f0ff] file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-[#1456d9]"
                />
                <p className="text-xs leading-5 text-[#8390a7]">Você pode substituir as fotos atuais removendo-as e anexar JPEG, JPG, PNG, WEBP, HEIC e outros formatos de imagem aceitos pelo dispositivo.</p>
              </>
            ) : (
              <p className="rounded-xl border border-[#e7ebf2] bg-[#f8fafd] px-3 py-2 text-xs leading-5 text-[#60708d]">Esta solicitação não possui um item de EPI ou ferramenta para receber novos anexos. As fotos atuais podem ser mantidas.</p>
            )}
            {photoUrls.length > 0 && (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {photoUrls.map((url, index) => (
                  <div key={`${url}-${index}`} className="group relative aspect-square overflow-hidden rounded-xl border border-[#dfe6f2] bg-[#f8fafd]">
                    {failedPhotoIndexes.has(index) ? (
                      <div className="flex h-full w-full items-center justify-center p-2 text-center">
                        <span className="max-w-full break-words text-[10px] font-semibold leading-4 text-[#60708d]" title={getImageFileName(url, index)}>{getImageFileName(url, index)}</span>
                      </div>
                    ) : (
                      <img src={url} alt={`Foto anexada ${index + 1}`} className="h-full w-full object-contain p-1" loading="lazy" decoding="async" onError={() => setFailedPhotoIndexes((current) => new Set(current).add(index))} />
                    )}
                    <button
                      type="button"
                      aria-label={`Excluir foto ${index + 1}`}
                      onClick={() => setPhotoUrls((current) => current.filter((_, photoIndex) => photoIndex !== index))}
                      className="absolute right-1 top-1 inline-flex h-7 w-7 items-center justify-center rounded-full bg-red-600 text-white shadow-sm transition hover:bg-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button variant="outline" onClick={() => onOpenChange(false)} className="rounded-xl border-[#dfe6f2]">Cancelar</Button>
          <Button onClick={handleSubmit} disabled={!request || !reason.trim() || isUploading || updateMutation.isPending} className="rounded-xl bg-[#1456d9] text-white hover:bg-[#0f3fa8]">
            {isUploading ? <><Upload className="mr-2 h-4 w-4" /> Enviando fotos...</> : updateMutation.isPending ? "Salvando..." : "Salvar alterações"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RequestCard({ request, onEdit }: { request: any; onEdit: (request: any) => void }) {
  const { reason, photos: reasonPhotos } = extractReason(request.reason);
  const primaryPhotos: string[] = (Array.isArray(request.photoUrls) && request.photoUrls.length > 0 ? request.photoUrls : reasonPhotos)
    .map((photo: unknown) => normalizeRequestPhotoUrl(typeof photo === "string" ? photo : ""))
    .filter((photo: string): photo is string => Boolean(photo));
  const fallbackPhotos: string[] = (Array.isArray(request.photoFallbackUrls) && request.photoFallbackUrls.length > 0 ? request.photoFallbackUrls : reasonPhotos)
    .map((photo: unknown) => normalizeRequestPhotoUrl(typeof photo === "string" ? photo : ""))
    .filter((photo: string): photo is string => Boolean(photo));
  const [photos, setPhotos] = useState<string[]>(primaryPhotos);
  const photoNames = photos.map((photo, index) => getImageFileName(photo, index));
  const [failedPhotoIndexes, setFailedPhotoIndexes] = useState<Set<number>>(new Set());
  const [retriedPhotoIndexes, setRetriedPhotoIndexes] = useState<Set<number>>(new Set());
  const [fullscreenIndex, setFullscreenIndex] = useState<number | null>(null);

  useEffect(() => {
    setPhotos(primaryPhotos);
    setFailedPhotoIndexes(new Set());
    setRetriedPhotoIndexes(new Set());
  }, [request.id, request.reason, request.photoUrls, request.photoFallbackUrls]);

  const handlePhotoError = (index: number) => {
    const currentPhoto = photos[index];
    if (currentPhoto && !retriedPhotoIndexes.has(index)) {
      setRetriedPhotoIndexes((current) => new Set(current).add(index));
      const separator = currentPhoto.includes("?") ? "&" : "?";
      setPhotos((current) => current.map((photo, photoIndex) => photoIndex === index ? `${photo}${separator}request-photo-retry=${request.updatedAt ? encodeURIComponent(String(request.updatedAt)) : request.id}` : photo));
      return;
    }

    const fallback = fallbackPhotos[index];
    if (fallback && currentPhoto !== fallback) {
      setPhotos((current) => current.map((photo, photoIndex) => photoIndex === index ? fallback : photo));
      return;
    }
    setFailedPhotoIndexes((current) => new Set(current).add(index));
  };

  return (
    <Card className="overflow-hidden rounded-2xl border-0 shadow-[0_4px_14px_rgba(26,48,86,.08)]">
      <CardContent className="p-4 sm:p-5">
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <Badge className={`border ${getTypeClass(request.type)}`}>{getTypeLabel(request.type)}</Badge>
                <Badge className={`border ${getStatusClass(request.status)}`}>{getStatusLabel(request.status)}</Badge>
                <span className="text-xs text-[#8390a7]">Solicitação #{request.id}</span>
              </div>
              <h2 className="break-words text-base font-bold text-[#17243c] sm:text-lg">{getItemLabel(request)}{request.itemId ? ` — ID ${request.itemId}` : ""}</h2>
              <p className="mt-1 text-xs text-[#8390a7]">Enviada em {formatDate(request.createdAt)}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {request.status === "pending" && (
                <Button type="button" size="sm" onClick={() => onEdit(request)} className="h-9 rounded-xl bg-[#e9f0ff] px-3 text-xs font-semibold text-[#1456d9] hover:bg-[#dce8ff]">
                  <Pencil className="mr-1.5 h-3.5 w-3.5" />
                  Editar
                </Button>
              )}
              {request.status === "pending" ? <Clock3 className="hidden h-5 w-5 text-amber-500 sm:block" /> : null}
              {request.status === "review" ? <AlertCircle className="hidden h-5 w-5 text-blue-500 sm:block" /> : null}
              {request.status === "approved" ? <CheckCircle2 className="hidden h-5 w-5 text-emerald-500 sm:block" /> : null}
              {request.status === "rejected" ? <XCircle className="hidden h-5 w-5 text-red-500 sm:block" /> : null}
            </div>
          </div>

          {request.responseNote && (
            <div className="rounded-xl border-l-2 border-[#159a78] bg-[#f0faf6] p-3">
              <p className="mb-1 text-xs font-semibold text-[#159a78]">Observação do gestor</p>
              <p className="whitespace-pre-wrap break-words text-sm leading-6 text-[#17243c]">{request.responseNote}</p>
            </div>
          )}

          <div className="rounded-xl border-l-2 border-[#1456d9] bg-[#f5f8ff] p-3">
            <p className="mb-1 text-[11px] font-bold uppercase tracking-wider text-[#1456d9]">Observação do técnico</p>
            <p className="whitespace-pre-wrap break-words text-sm leading-6 text-[#42526e]">{reason}</p>
          </div>

          {photos.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-semibold text-[#60708d]">Fotos anexadas: {photos.length}</p>
              <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
                {photos.map((photo: string, index: number) => (
                  <button
                    key={`${photo}-${index}`}
                    type="button"
                    onClick={() => failedPhotoIndexes.has(index) ? window.open(photo, "_blank", "noopener,noreferrer") : setFullscreenIndex(index)}
                    className="group block h-24 w-24 overflow-hidden rounded-xl border border-[#dfe6f2] bg-[#f8fafd] text-left sm:h-28 sm:w-28"
                    aria-label={`Abrir ${photoNames[index] || `foto anexada ${index + 1}`}`}
                  >
                    {failedPhotoIndexes.has(index) ? (
                      <span className="flex h-full w-full items-center justify-center px-2 text-center text-[10px] font-semibold leading-4 text-[#60708d]" title={photoNames[index]}>{photoNames[index]}</span>
                    ) : (
                      <img
                        src={photo}
                        alt={`Foto anexada ${index + 1}`}
                        className="h-full w-full object-contain p-1 transition duration-200 group-hover:scale-105"
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() => handlePhotoError(index)}
                      />
                    )}
                  </button>
                ))}
              </div>
              {fullscreenIndex !== null && photos[fullscreenIndex] && (
                <ImageViewer
                  src={photos[fullscreenIndex]}
                  images={photos}
                  fileNames={photoNames}
                  currentIndex={fullscreenIndex}
                  onNavigate={setFullscreenIndex}
                  onClose={() => setFullscreenIndex(null)}
                />
              )}
            </div>
          )}

          <Timeline request={request} />

        </div>
      </CardContent>
    </Card>
  );
}

export default function TechnicianRequests() {
  const { user, loading } = useAuth();
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [page, setPage] = useState(1);
  const [editRequest, setEditRequest] = useState<any | null>(null);

  const { data: settingsData } = trpc.settings.get.useQuery(undefined, {
    enabled: !loading && isTechnicianRole(user?.role),
  });
  const maxPhotos = settingsData?.maxPhotosPerRequest ?? 3;

  const requestsQuery = trpc.requests.list.useQuery({
    status: statusFilter,
    type: typeFilter,
    page,
    pageSize: 50,
  }, {
    enabled: !loading && isTechnicianRole(user?.role),
    refetchOnWindowFocus: true,
  });

  const requests = requestsQuery.data?.items ?? [];
  const totalPages = Math.max(1, Math.ceil((requestsQuery.data?.total ?? 0) / 50));
  const summary = useMemo(() => ({
    pending: requestsQuery.data?.pendingCount ?? 0,
    review: requestsQuery.data?.reviewCount ?? 0,
    approved: requestsQuery.data?.completedCount ?? 0,
    total: requestsQuery.data?.total ?? 0,
  }), [requestsQuery.data]);

  const changeStatus = (value: StatusFilter) => {
    setStatusFilter(value);
    setPage(1);
  };

  const changeType = (value: TypeFilter) => {
    setTypeFilter(value);
    setPage(1);
  };

  if (loading) {
    return <div className="min-h-screen bg-[#f5f7fb]" />;
  }

  if (!user || !isTechnicianRole(user.role)) {
    return (
      <div className="min-h-screen bg-[#f5f7fb] text-[#17243c]">
        <TopNav />
        <main className="mx-auto max-w-3xl px-4 py-16 text-center md:px-8">
          <FileText className="mx-auto h-12 w-12 text-[#1456d9]" />
          <h1 className="mt-5 text-2xl font-bold">Área exclusiva do técnico</h1>
          <p className="mt-3 text-sm text-[#60708d]">Esta aba mostra somente as solicitações do técnico autenticado.</p>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f7fb] text-[#17243c]">
      <TopNav />
      <main className="mx-auto max-w-[1200px] space-y-6 px-4 py-6 sm:px-6 md:py-10">
        <section>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#1456d9]">Acompanhamento</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Minhas solicitações</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#60708d]">Acompanhe o andamento dos pedidos enviados ao gestor e consulte cada etapa do atendimento.</p>
        </section>

        <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <div className="rounded-2xl border border-amber-100 bg-white p-4 shadow-sm"><p className="text-xs text-[#8390a7]">Pendentes</p><p className="mt-1 text-2xl font-bold text-amber-700">{summary.pending}</p></div>
          <div className="rounded-2xl border border-blue-100 bg-white p-4 shadow-sm"><p className="text-xs text-[#8390a7]">Em análise</p><p className="mt-1 text-2xl font-bold text-blue-700">{summary.review}</p></div>
          <div className="rounded-2xl border border-emerald-100 bg-white p-4 shadow-sm"><p className="text-xs text-[#8390a7]">Concluídas</p><p className="mt-1 text-2xl font-bold text-emerald-700">{summary.approved}</p></div>
          <div className="rounded-2xl border border-[#e7ebf2] bg-white p-4 shadow-sm"><p className="text-xs text-[#8390a7]">Total</p><p className="mt-1 text-2xl font-bold text-[#17243c]">{summary.total}</p></div>
        </section>

        <section className="rounded-2xl border border-[#e7ebf2] bg-white p-4 shadow-sm sm:p-5">
          <div className="mb-3 flex items-center gap-2 text-sm font-bold text-[#17243c]"><Filter className="h-4 w-4 text-[#1456d9]" /> Filtrar solicitações</div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Select value={statusFilter} onValueChange={(value) => changeStatus(value as StatusFilter)}>
              <SelectTrigger className="h-11 rounded-xl border-[#dfe6f2] bg-white"><SelectValue placeholder="Todos os status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os status</SelectItem>
                <SelectItem value="pending">Pendentes</SelectItem>
                <SelectItem value="review">Em análise</SelectItem>
                <SelectItem value="approved">Concluídas</SelectItem>
                <SelectItem value="rejected">Recusadas</SelectItem>
              </SelectContent>
            </Select>
            <Select value={typeFilter} onValueChange={(value) => changeType(value as TypeFilter)}>
              <SelectTrigger className="h-11 rounded-xl border-[#dfe6f2] bg-white"><SelectValue placeholder="Todos os tipos" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os tipos</SelectItem>
                <SelectItem value="epi">EPI</SelectItem>
                <SelectItem value="tool">Ferramenta</SelectItem>
                <SelectItem value="maintenance">Manutenção</SelectItem>
                <SelectItem value="oncall">Sobreaviso</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </section>

        {requestsQuery.isLoading ? (
          <div className="flex min-h-56 items-center justify-center rounded-2xl border border-[#e7ebf2] bg-white"><Loader2 className="h-7 w-7 animate-spin text-[#1456d9]" /></div>
        ) : requestsQuery.isError ? (
          <div className="rounded-2xl border border-red-100 bg-white p-8 text-center"><AlertCircle className="mx-auto h-8 w-8 text-red-500" /><p className="mt-3 text-sm font-semibold text-red-700">Não foi possível carregar suas solicitações.</p><Button onClick={() => requestsQuery.refetch()} className="mt-4 rounded-xl bg-[#1456d9] text-white">Tentar novamente</Button></div>
        ) : requests.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[#cfd8e6] bg-white p-10 text-center"><FileText className="mx-auto h-10 w-10 text-[#9aabc2]" /><h2 className="mt-4 text-lg font-bold text-[#17243c]">Nenhuma solicitação encontrada</h2><p className="mt-2 text-sm text-[#60708d]">Quando você enviar uma solicitação, ela aparecerá aqui com o andamento completo.</p></div>
        ) : (
          <section className="space-y-4">
            {requests.map((request: any) => <RequestCard key={request.id} request={request} onEdit={setEditRequest} />)}
          </section>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between rounded-2xl border border-[#e7ebf2] bg-white p-3 text-sm shadow-sm sm:p-4">
            <Button variant="outline" disabled={page <= 1 || requestsQuery.isFetching} onClick={() => setPage((current) => Math.max(1, current - 1))} className="rounded-xl border-[#dfe6f2]">Anterior</Button>
            <span className="text-xs font-semibold text-[#60708d]">Página {page} de {totalPages}</span>
            <Button variant="outline" disabled={page >= totalPages || requestsQuery.isFetching} onClick={() => setPage((current) => Math.min(totalPages, current + 1))} className="rounded-xl border-[#dfe6f2]">Próxima</Button>
          </div>
        )}

        <RequestEditDialog
          request={editRequest}
          maxPhotos={maxPhotos}
          open={editRequest !== null}
          onOpenChange={(open) => { if (!open) setEditRequest(null); }}
          onSaved={async () => {
            setEditRequest(null);
            await requestsQuery.refetch();
          }}
        />
      </main>
    </div>
  );
}

      
      
