import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { trpc } from "@/lib/trpc";
import { TopNav } from "@/components/TopNav";
import { CarFront, Plus, Trash2, History, Upload, Image as ImageIcon, Pencil, Camera, MessageSquarePlus } from "lucide-react";
import { ItemLogsModal } from "@/components/ItemLogsModal";
import { ImageViewer } from "@/components/ImageViewer";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { IMAGE_FILE_ACCEPT, processFilesForUpload } from "@/lib/imageUtils";
import { ObservationFields, ObservationMessageBox, ObservationSummary } from "@/components/ObservationFields";
import { getTechnicianMessage } from "@/lib/observationUtils";

export default function Vehicles() {
  const { user } = useAuth();
  const remoteManagerId = typeof window !== "undefined" ? sessionStorage.getItem("remote_manager_id") : null;
  const remoteManagerName = typeof window !== "undefined" ? sessionStorage.getItem("remote_manager_name") : null;
  const numericRemoteId = remoteManagerId ? Number(remoteManagerId) : undefined;
  const isRemote = !!numericRemoteId;

  const isAdmin = user?.role === "admin" || isRemote;
  const utils = trpc.useUtils();
  const [searchId, setSearchId] = useState("");
  const [searchText, setSearchText] = useState("");
  const [stockFilter, setStockFilter] = useState<"Todos" | "Disponível" | "Em uso">("Todos");
  const [page, setPage] = useState(1);
  const { data: vehiclesData, isLoading } = trpc.vehicles.list.useQuery({ page, pageSize: 10, search: searchText || undefined, searchId: searchId || undefined, ...(numericRemoteId ? { managerId: numericRemoteId } : {}) });
  const vehiclesList = vehiclesData?.items ?? [];
  const totalPages = Math.ceil((vehiclesData?.total ?? 0) / 10) || 1;
  const getVehicleStockState = (vehicle: any) => vehicle.technicianId && vehicle.technicianId > 0 ? "Em uso" : "Disponível";
  const stockFilterOptions: Array<"Todos" | "Disponível" | "Em uso"> = ["Todos", "Disponível", "Em uso"];
  const filteredVehicles = vehiclesList.filter((vehicle: any) => stockFilter === "Todos" || getVehicleStockState(vehicle) === stockFilter);
  const stockFilterCounts = stockFilterOptions.reduce<Record<string, number>>((counts, filter) => {
    counts[filter] = vehiclesList.filter((vehicle: any) => filter === "Todos" || getVehicleStockState(vehicle) === filter).length;
    return counts;
  }, {});
  const { data: usersList = [] } = trpc.users.list.useQuery(numericRemoteId ? { managerId: numericRemoteId } : undefined, { enabled: isAdmin });

  const createMut = trpc.vehicles.create.useMutation({ onSuccess: (data) => { utils.vehicles.list.invalidate(); setShowCreate(false); toast.success("Veículo cadastrado. Token: " + (data as any)?.accessToken); } });
  const updateMut = trpc.vehicles.update.useMutation({ onSuccess: () => { utils.vehicles.list.invalidate(); setEditId(null); toast.success("Veículo atualizado"); } });
  const deleteMut = trpc.vehicles.delete.useMutation({ onSuccess: () => { utils.vehicles.list.invalidate(); toast.success("Veículo removido"); } });
  const addNoteMut = trpc.vehicles.addNote.useMutation({ onSuccess: () => { utils.vehicles.list.invalidate(); setNoteId(null); toast.success("Observação salva"); } });
  const createMaintMut = trpc.vehicles.createMaintenance.useMutation({ onSuccess: () => { utils.vehicles.maintenances.invalidate(); setMaintVehicleId(null); toast.success("Manutenção solicitada"); } });
  
  const uploadMut = trpc.photos.upload.useMutation({
    onSuccess: () => {
      if (photoVehicleId) utils.vehicles.getPhotos.invalidate({ vehicleId: photoVehicleId });
    },
    onError: (err) => toast.error(err.message || "Não foi possível enviar a foto."),
  });

  const updateCaptionMut = trpc.photos.updateCaption.useMutation({
    onSuccess: () => {
      if (photoVehicleId) utils.vehicles.getPhotos.invalidate({ vehicleId: photoVehicleId });
      toast.success("Legenda atualizada com sucesso!");
    },
    onError: (err) => toast.error(err.message || "Erro ao atualizar legenda."),
  });

  const [editingCaptionId, setEditingCaptionId] = useState<number | null>(null);
  const [captionText, setCaptionText] = useState("");

  const [showCreate, setShowCreate] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [noteId, setNoteId] = useState<number | null>(null);
  const [maintVehicleId, setMaintVehicleId] = useState<number | null>(null);
  const [photoVehicleId, setPhotoVehicleId] = useState<number | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [historyTarget, setHistoryTarget] = useState<{ id: number; name: string } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const [form, setForm] = useState({ technicianId: 0, plate: "", model: "", year: 0, notes: "", publicNote: "", privateNote: "" });
  const [noteText, setNoteText] = useState("");
  const [notePrivateText, setNotePrivateText] = useState("");
  const [maintText, setMaintText] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const openEdit = (v: any) => { setForm({ technicianId: v.technicianId || 0, plate: v.plate, model: v.model, year: v.year ?? 0, notes: v.notes ?? "", publicNote: v.publicNote ?? "", privateNote: v.privateNote ?? "" }); setEditId(v.id); };
  const resetForm = () => setForm({ technicianId: 0, plate: "", model: "", year: 0, notes: "", publicNote: "", privateNote: "" });

  const processAndUploadFiles = async (files: FileList | File[]) => {
    if (!photoVehicleId) return;
    setIsUploading(true);
    try {
      const compressedFiles = await processFilesForUpload(files);
      toast.info(`Compactando e enviando ${compressedFiles.length} foto(s)...`);
      
      for (const file of compressedFiles) {
        const reader = new FileReader();
        await new Promise<void>((resolve) => {
          reader.onload = () => {
            const base64 = (reader.result as string).split(",")[1];
            uploadMut.mutate(
              { entityType: "vehicle", entityId: photoVehicleId, fileName: file.name, mimeType: file.type, base64 },
              {
                onSettled: () => resolve(),
              }
            );
          };
          reader.readAsDataURL(file);
        });
      }
      toast.success("Todas as fotos foram compactadas e enviadas com sucesso!");
      utils.vehicles.getPhotos.invalidate({ vehicleId: photoVehicleId });
      setPhotoVehicleId(null);
    } catch (err: any) {
      toast.error(err?.message || "Erro no envio das fotos.");
    } finally {
      setIsUploading(false);
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    await processAndUploadFiles(e.target.files);
    e.target.value = "";
  };

  const detailVehicle = vehiclesList.find((v: any) => v.id === detailId);

  return (
    <div className="min-h-screen bg-[#f5f7fb]">
      <TopNav />
      <div className="p-6 md:p-10 max-w-[1500px] mx-auto pb-20">
        <div className="flex items-center gap-3 mb-2">
          <div className="h-10 w-10 rounded-xl bg-[#159a78]/10 text-[#159a78] grid place-items-center"><CarFront className="h-5 w-5" /></div>
          <div>
            <p className="text-[10px] font-bold tracking-[.2em] text-[#159a78] uppercase">Frota</p>
            <h1 className="text-2xl font-bold tracking-tight">Veículos</h1>
          </div>
          {isAdmin && (
            <Button onClick={() => { resetForm(); setShowCreate(true); }} className="ml-auto rounded-xl bg-[#d9f36a] hover:bg-[#c6e354] text-[#10213f] gap-2 font-semibold">
              <Plus className="h-4 w-4" /> Novo veículo
            </Button>
          )}
        </div>
        <p className="text-sm text-[#8390a7] mb-8 ml-[52px]">
          {isAdmin ? "Gerencie veículos vinculados, manutenções e fotos da frota." : "Seus veículos vinculados. Anexe fotos e solicite manutenções."}
        </p>

        {/* Barra de pesquisa por ID, modelo, placa e condição */}
        <div className="bg-white p-4 rounded-2xl border border-[#e7ebf2] shadow-sm mb-6 space-y-3">
          <div className="flex flex-wrap gap-4 items-end">
            <div className="w-full sm:w-40">
              <Label className="text-xs text-[#8390a7] mb-1 block">Pesquisar por ID</Label>
              <Input placeholder="Ex: 0" inputMode="numeric" value={searchId} onChange={e => { setSearchId(e.target.value); setPage(1); }} className="h-9 text-xs rounded-xl" />
            </div>
            <div className="flex-1 min-w-[200px]">
              <Label className="text-xs text-[#8390a7] mb-1 block">Pesquisar por modelo ou placa</Label>
              <Input placeholder="Ex: Strada ou ABC-1234..." value={searchText} onChange={e => { setSearchText(e.target.value); setPage(1); }} className="h-9 text-xs rounded-xl" />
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
                    : "border-[#dfe6f2] text-[#60708d] hover:bg-[#f5f8fc]"
                }`}
              >
                {filter} <span className="ml-1 opacity-75">({stockFilterCounts[filter] ?? 0})</span>
              </Button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="grid place-items-center py-20"><div className="h-8 w-8 rounded-full border-4 border-[#dfe6f2] border-t-[#159a78] animate-spin" /></div>
        ) : filteredVehicles.length === 0 ? (
          <Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl">
            <CardContent className="py-16 text-center">
              <CarFront className="h-12 w-12 mx-auto text-[#c8d1e0] mb-4" />
              <p className="font-semibold text-gray-700">Nenhum veículo encontrado</p>
              <p className="text-xs text-[#8390a7] mt-1">Cadastre um novo veículo ou ajuste sua busca.</p>
            </CardContent>
          </Card>
        ) : (
          <div className="bg-white rounded-2xl border border-[#e7ebf2] shadow-sm overflow-hidden">
            <Table>
              <TableHeader className="bg-[#f8fafc]">
                <TableRow>
                  <TableHead className="w-16">ID</TableHead>
                  <TableHead>Veículo</TableHead>
                  <TableHead>Placa</TableHead>
                  <TableHead>Ano</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Técnico Vinculado</TableHead>
                  <TableHead className="text-right">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredVehicles.map((v: any) => {
                  const assignedUser = usersList.find((u: any) => u.id === v.technicianId);
                  const isAssigned = Boolean(v.technicianId && v.technicianId > 0);
                  return (
                    <TableRow key={v.id} className="hover:bg-[#fcfdfd]">
                      <TableCell className="font-semibold text-xs text-[#8390a7]">#{v.displayId ?? 0}</TableCell>
                      <TableCell className="font-medium text-[#10213f]">{v.model}</TableCell>
                      <TableCell><span className="font-mono bg-gray-100 text-gray-800 px-2 py-0.5 rounded text-xs">{v.plate}</span></TableCell>
                      <TableCell className="text-sm text-gray-600">{v.year || "—"}</TableCell>
                      <TableCell>
                        <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${isAssigned ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
                          {isAssigned ? "Em uso" : "Disponível"}
                        </span>
                      </TableCell>
                      <TableCell className="text-sm">{assignedUser ? assignedUser.name : <span className="text-[#8390a7]">Nenhum (No estoque)</span>}
                          <ObservationSummary publicNote={v.publicNote} technicianNote={v.technicianNote} legacyNote={v.notes} canViewPrivate={isAdmin} className="mt-2 max-w-xs text-left" />
                      </TableCell>
                      <TableCell className="text-right space-x-2">
                        <Button size="sm" variant="outline" onClick={() => setDetailId(v.id)} className="rounded-xl text-xs h-8">
                          Detalhes / Fotos
                        </Button>
                        <Button size="sm" variant="outline" onClick={() => { setPhotoVehicleId(v.id); fileRef.current?.click(); }} className="rounded-xl text-xs h-8 text-[#159a78] border-[#159a78]/30 hover:bg-[#159a78]/10" title="Adicionar fotos (múltiplas ou arrastar)">
                          <Camera className="h-3.5 w-3.5 mr-1" /> Fotos
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => setHistoryTarget({ id: v.id, name: `${v.model} (${v.plate})` })} className="rounded-xl text-xs h-8 text-[#8390a7]" title="Histórico">
                          <History className="h-3.5 w-3.5" />
                        </Button>
                        {(isAdmin || isAssigned) && (
                          <Button size="sm" variant="ghost" onClick={() => { setNoteId(v.id); setNoteText(isAdmin ? (v.publicNote || v.notes || "") : getTechnicianMessage(v.technicianNote)); setNotePrivateText(isAdmin ? (v.privateNote || "") : ""); }} className="h-8 w-8 p-0 rounded-xl text-[#1456d9] hover:bg-[#e8efff]" title={isAdmin ? "Editar observações" : "Adicionar observação do técnico"}>
                            <MessageSquarePlus className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        {isAdmin && (
                          <>
                            <Button size="sm" variant="ghost" onClick={() => openEdit(v)} className="h-8 w-8 p-0 rounded-xl"><Pencil className="h-3.5 w-3.5 text-blue-600" /></Button>
                            <Button size="sm" variant="ghost" onClick={() => { if (window.confirm("Deseja realmente excluir este veículo?")) deleteMut.mutate({ id: v.id }); }} className="h-8 w-8 p-0 rounded-xl"><Trash2 className="h-3.5 w-3.5 text-red-600" /></Button>
                          </>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}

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

        <input ref={fileRef} type="file" accept={IMAGE_FILE_ACCEPT} multiple className="hidden" onChange={handlePhotoUpload} />

        {/* Modal: Histórico de movimentações */}
        {historyTarget && (
          <ItemLogsModal isOpen={true} onClose={() => setHistoryTarget(null)} itemType="vehicle" itemId={historyTarget.id} itemName={historyTarget.name} />
        )}

        {/* Dialog: Cadastrar veículo */}
        <Dialog open={showCreate} onOpenChange={setShowCreate}>
          <DialogContent className="sm:max-w-md rounded-2xl">
            <DialogHeader><DialogTitle>Cadastrar novo veículo</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-2">
              <div><Label>Modelo</Label><Input className="mt-1" value={form.model} onChange={e => setForm(f => ({ ...f, model: e.target.value }))} placeholder="Ex: Fiat Strada" /></div>
              <div><Label>Placa</Label><Input className="mt-1" value={form.plate} onChange={e => setForm(f => ({ ...f, plate: e.target.value }))} placeholder="Ex: ABC-1234" /></div>
              <div><Label>Ano</Label><Input type="number" className="mt-1" value={form.year || ""} onChange={e => setForm(f => ({ ...f, year: Number(e.target.value) }))} placeholder="Ex: 2024" /></div>
              <div>
                <Label>Vincular a Técnico (Opcional)</Label>
                <Select value={String(form.technicianId)} onValueChange={val => setForm(f => ({ ...f, technicianId: Number(val) }))}>
                  <SelectTrigger className="mt-1"><SelectValue placeholder="Selecione o técnico..." /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">Nenhum (No estoque)</SelectItem>
                    {usersList.map((u: any) => (<SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>))}
                  </SelectContent>
                </Select>
              </div>
              <ObservationFields publicValue={form.publicNote} privateValue={form.privateNote} onPublicChange={(publicNote) => setForm(f => ({ ...f, publicNote }))} onPrivateChange={(privateNote) => setForm(f => ({ ...f, privateNote }))} showPrivate={isAdmin} publicPlaceholder="Estado de conservação, acessórios e informações para a equipe..." />
              <Button onClick={() => createMut.mutate({ plate: form.plate, model: form.model, year: form.year || undefined, technicianId: form.technicianId > 0 ? form.technicianId : 0, notes: form.notes || undefined, publicNote: form.publicNote || undefined, privateNote: form.privateNote || undefined })} disabled={!form.plate || !form.model || createMut.isPending} className="w-full rounded-xl bg-[#159a78] hover:bg-[#117a5f] text-white font-semibold">
                {createMut.isPending ? "Cadastrando..." : "Cadastrar veículo"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Dialog: Editar veículo */}
        <Dialog open={editId !== null} onOpenChange={() => setEditId(null)}>
          <DialogContent className="sm:max-w-md rounded-2xl">
            <DialogHeader><DialogTitle>Editar veículo</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-2">
              <div><Label>Modelo</Label><Input className="mt-1" value={form.model} onChange={e => setForm(f => ({ ...f, model: e.target.value }))} /></div>
              <div><Label>Placa</Label><Input className="mt-1" value={form.plate} onChange={e => setForm(f => ({ ...f, plate: e.target.value }))} /></div>
              <div><Label>Ano</Label><Input type="number" className="mt-1" value={form.year || ""} onChange={e => setForm(f => ({ ...f, year: Number(e.target.value) }))} /></div>
              <div>
                <Label>Vincular a Técnico</Label>
                <Select value={String(form.technicianId)} onValueChange={val => setForm(f => ({ ...f, technicianId: Number(val) }))}>
                  <SelectTrigger className="mt-1"><SelectValue placeholder="Selecione o técnico..." /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">Nenhum (No estoque)</SelectItem>
                    {usersList.map((u: any) => (<SelectItem key={u.id} value={String(u.id)}>{u.name}</SelectItem>))}
                  </SelectContent>
                </Select>
              </div>
              <ObservationFields publicValue={form.publicNote} privateValue={form.privateNote} onPublicChange={(publicNote) => setForm(f => ({ ...f, publicNote }))} onPrivateChange={(privateNote) => setForm(f => ({ ...f, privateNote }))} showPrivate={isAdmin} />
              <Button onClick={() => editId && updateMut.mutate({ id: editId, plate: form.plate, model: form.model, year: form.year || undefined, technicianId: form.technicianId > 0 ? form.technicianId : undefined, notes: form.notes || undefined, publicNote: form.publicNote || undefined, privateNote: form.privateNote || undefined })} disabled={updateMut.isPending} className="w-full rounded-xl bg-[#159a78] hover:bg-[#117a5f] text-white font-semibold">
                {updateMut.isPending ? "Salvando..." : "Salvar alterações"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Dialog: Detalhes do veículo */}
        <Dialog open={detailId !== null} onOpenChange={() => setDetailId(null)}>
          <DialogContent className="sm:max-w-3xl rounded-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>Detalhes — {detailVehicle?.model} ({detailVehicle?.plate})</DialogTitle></DialogHeader>
            {detailVehicle && (
              <VehicleDetail
                vehicle={detailVehicle}
                isAdmin={isAdmin}
                onTriggerUpload={(vehicleId) => {
                  setPhotoVehicleId(vehicleId);
                  fileRef.current?.click();
                }}
                onFilesDropped={async (files) => {
                  setPhotoVehicleId(detailVehicle.id);
                  await processAndUploadFiles(files);
                }}
                isUploading={isUploading}
                isDragging={isDragging}
                setIsDragging={setIsDragging}
              />
            )}
          </DialogContent>
        </Dialog>

        <Dialog open={noteId !== null} onOpenChange={(open) => { if (!open) { setNoteId(null); setNoteText(""); setNotePrivateText(""); } }}>
          <DialogContent className="sm:max-w-md rounded-2xl">
            <DialogHeader><DialogTitle>Editar observação</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-2">
              {isAdmin ? (
                <div className="space-y-3">
                  <ObservationMessageBox label="Observação do gestor" value={noteText} onChange={setNoteText} placeholder="Registre uma observação visível para a equipe..." helperText="Esta mensagem ficará visível para os utilizadores autorizados da equipe." tone="manager" showPrivate privateValue={notePrivateText} onPrivateChange={setNotePrivateText} />
                  <ObservationMessageBox label="Observação do técnico" value={getTechnicianMessage(vehiclesList.find((vehicle: any) => vehicle.id === noteId)?.technicianNote)} readOnly placeholder="Nenhuma observação do técnico registrada." helperText="A mensagem registrada pelo técnico aparece aqui somente para consulta." tone="technician" />
                </div>
              ) : (
                <div className="space-y-3">
                  <ObservationMessageBox label="Observação do gestor" value={vehiclesList.find((vehicle: any) => vehicle.id === noteId)?.publicNote || vehiclesList.find((vehicle: any) => vehicle.id === noteId)?.notes} readOnly placeholder="Nenhuma observação do gestor registrada." helperText="Esta mensagem foi deixada pelo gestor e é visível para a equipe." tone="manager" />
                  <ObservationMessageBox label="Observação do técnico" value={noteText} onChange={setNoteText} placeholder="Registre uma observação sobre este veículo..." helperText="Sua mensagem aparecerá abaixo da observação do gestor." tone="technician" />
                </div>
              )}
              <Button onClick={() => noteId && addNoteMut.mutate(isAdmin ? { id: noteId, publicNote: noteText, privateNote: notePrivateText } : { id: noteId, technicianNote: noteText })} disabled={addNoteMut.isPending} className="w-full rounded-xl bg-[#1456d9] hover:bg-[#0f45b0] text-white font-semibold">
                {addNoteMut.isPending ? "Salvando..." : "Salvar"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}

function VehicleDetail({
  vehicle,
  isAdmin,
  onTriggerUpload,
  onFilesDropped,
  isUploading,
  isDragging,
  setIsDragging,
}: {
  vehicle: any;
  isAdmin: boolean;
  onTriggerUpload: (id: number) => void;
  onFilesDropped: (files: FileList | File[]) => void;
  isUploading: boolean;
  isDragging: boolean;
  setIsDragging: (val: boolean) => void;
}) {
  const [fullscreenIndex, setFullscreenIndex] = useState<number | null>(null);
  const { data: photos = [] } = trpc.vehicles.getPhotos.useQuery({ vehicleId: vehicle.id }, { staleTime: 60_000 });
  const { data: maintenances = [] } = trpc.vehicles.maintenances.useQuery({ vehicleId: vehicle.id }, { staleTime: 60_000 });
  const utils = trpc.useUtils();
  const scheduleMut = trpc.vehicles.scheduleMaintenance.useMutation({ onSuccess: () => { utils.vehicles.maintenances.invalidate(); toast.success("Manutenção agendada"); } });
  const completeMut = trpc.vehicles.completeMaintenance.useMutation({ onSuccess: () => { utils.vehicles.maintenances.invalidate(); toast.success("Manutenção concluída"); } });
  const deletePhotoMut = trpc.photos.delete.useMutation({
    onSuccess: () => {
      utils.vehicles.getPhotos.invalidate({ vehicleId: vehicle.id });
      toast.success("Foto excluída com sucesso");
    },
    onError: (err) => toast.error(err.message || "Erro ao excluir foto"),
  });
  const clearNotesMut = trpc.vehicles.clearNotes.useMutation({
    onSuccess: () => {
      utils.vehicles.list.invalidate();
      toast.success("Observações removidas");
    },
    onError: (err) => toast.error(err.message || "Erro ao remover observações"),
  });

  const [scheduleId, setScheduleId] = useState<number | null>(null);
  const [schedForm, setSchedForm] = useState({ scheduledAt: "", location: "", serviceDescription: "" });
  const [maintenancePhotoId, setMaintenancePhotoId] = useState<number | null>(null);
  const [editingCaptionId, setEditingCaptionId] = useState<number | null>(null);
  const [captionText, setCaptionText] = useState("");
  const maintenanceFileRef = useRef<HTMLInputElement>(null);
  const updateCaptionMut = trpc.photos.updateCaption.useMutation({
    onSuccess: () => {
      utils.vehicles.getPhotos.invalidate({ vehicleId: vehicle.id });
      toast.success("Legenda atualizada com sucesso!");
    },
    onError: (err) => toast.error(err.message || "Erro ao atualizar legenda."),
  });
  const uploadMaintenancePhotoMut = trpc.photos.upload.useMutation({
    onSuccess: () => { if (maintenancePhotoId) utils.photos.list.invalidate({ entityType: "maintenance", entityId: maintenancePhotoId }); toast.success("Foto da manutenção enviada"); setMaintenancePhotoId(null); },
    onError: (error) => toast.error(error.message || "Não foi possível enviar a foto."),
  });

  const handleMaintenancePhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!event.target.files || event.target.files.length === 0 || !maintenancePhotoId) return;
    const compressed = await processFilesForUpload(event.target.files);
    for (const file of compressed) {
      const reader = new FileReader();
      await new Promise<void>((resolve) => {
        reader.onload = () => {
          const base64 = (reader.result as string).split(",")[1];
          uploadMaintenancePhotoMut.mutate({ entityType: "maintenance", entityId: maintenancePhotoId, fileName: file.name, mimeType: file.type, base64 }, { onSettled: () => resolve() });
        };
        reader.readAsDataURL(file);
      });
    }
    event.target.value = "";
  };

  const normalizeUrl = (url: string) => {
    if (!url) return "";
    if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:")) return url;
    if (url.startsWith("/manus-storage/")) return url;
    if (url.startsWith("storage/")) return "/" + url;
    return "/manus-storage/" + url.replace(/^\/+/, "");
  };
  const photoUrls = photos.map((p: any) => normalizeUrl(p.url));
  const photoCaptions = photos.map((p: any) => p.caption || "");
  const statusLabel: Record<string, string> = { pending: "Pendente", scheduled: "Agendada", completed: "Concluída", rejected: "Recusada", review: "Em análise" };
  const statusColor: Record<string, string> = { pending: "bg-amber-100 text-amber-700", scheduled: "bg-blue-100 text-blue-700", completed: "bg-green-100 text-green-700", rejected: "bg-red-100 text-red-700", review: "bg-purple-100 text-purple-700" };

  return (
    <div className="space-y-6 mt-4">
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
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-[#8390a7] mb-2">Informações</p>
        <div className="grid grid-cols-3 gap-4 text-sm">
          <div><span className="text-[#8390a7]">Placa:</span> <strong>{vehicle.plate}</strong></div>
          <div><span className="text-[#8390a7]">Modelo:</span> <strong>{vehicle.model}</strong></div>
          <div><span className="text-[#8390a7]">Ano:</span> <strong>{vehicle.year || "—"}</strong></div>
        </div>
        {(vehicle.notes || vehicle.publicNote || vehicle.privateNote || vehicle.technicianNote) && (
          <div className="mt-3 flex items-start gap-3 rounded-xl bg-[#f5f7fb] p-3">
            <ObservationSummary publicNote={vehicle.publicNote} technicianNote={vehicle.technicianNote} privateNote={vehicle.privateNote} legacyNote={vehicle.notes} canViewPrivate={isAdmin} className="min-w-0 flex-1" />
            {(vehicle.notes || vehicle.publicNote) && (
              <Button
                size="sm"
                variant="ghost"
                className="text-red-600 hover:bg-red-50 hover:text-red-700 text-xs h-7 shrink-0"
                onClick={() => {
                  if (window.confirm("Deseja realmente remover a observação pública deste veículo?")) {
                    clearNotesMut.mutate({ id: vehicle.id });
                  }
                }}
              >
                Remover pública
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Seção de Fotos com Arrastar e Soltar */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#8390a7]">Fotos ({photos.length})</p>
          <Button size="sm" onClick={() => onTriggerUpload(vehicle.id)} className="rounded-xl text-xs h-8 bg-[#159a78] hover:bg-[#117a5f] text-white gap-1.5" disabled={isUploading}>
            <Upload className="h-3.5 w-3.5" /> Adicionar fotos
          </Button>
        </div>

        {/* Dropzone */}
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
          onClick={() => onTriggerUpload(vehicle.id)}
          className={`border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition ${
            isDragging ? "border-[#159a78] bg-[#159a78]/10" : "border-[#e7ebf2] bg-[#fcfdfd] hover:border-[#159a78]/50"
          }`}
        >
          <ImageIcon className="h-8 w-8 mx-auto text-[#8390a7] mb-2" />
          <p className="text-xs font-semibold text-gray-700">Arraste e solte várias fotos aqui ou clique para selecionar</p>
          <p className="text-[11px] text-[#8390a7] mt-1">As imagens serão compactadas automaticamente antes do envio</p>
          {isUploading && <p className="text-xs font-bold text-[#159a78] mt-2 animate-pulse">Processando e compactando imagens...</p>}
        </div>

        {photos.length > 0 && (
          <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
            {photos.map((p: any, idx: number) => (
              <div key={p.id} className="relative group rounded-xl overflow-hidden border border-[#e7ebf2] bg-white p-3 shadow-sm">
                <div className="h-36 w-full flex items-center justify-center bg-[#f5f7fb] rounded-lg overflow-hidden cursor-pointer mb-2" onClick={() => setFullscreenIndex(idx)} title="Clique para ver em tela cheia">
                  <img
                    src={normalizeUrl(p.url)}
                    alt={`Foto do veículo ${idx + 1}`}
                    className="h-full w-full object-contain rounded hover:scale-105 transition duration-200 bg-white"
                    loading="lazy"
                    decoding="async"
                    width={640}
                    height={216}
                    onError={(e) => {
                      console.error("Erro ao carregar imagem:", p.url);
                    }}
                  />
                </div>
                
                {editingCaptionId === p.id ? (
                  <div className="space-y-1.5 mt-2">
                    <input
                      type="text"
                      value={captionText}
                      onChange={(e) => setCaptionText(e.target.value)}
                      placeholder="Adicione uma legenda..."
                      className="w-full text-xs px-2.5 py-1.5 border rounded-lg focus:outline-none focus:ring-1 focus:ring-[#1456d9]"
                    />
                    <div className="flex items-center justify-end gap-1.5">
                      <Button size="sm" variant="ghost" className="h-7 text-xs px-2" onClick={() => setEditingCaptionId(null)}>Cancelar</Button>
                      <Button size="sm" className="h-7 text-xs bg-[#1456d9] hover:bg-[#0f45b0] text-white px-2.5" onClick={() => {
                        updateCaptionMut.mutate({ id: p.id, caption: captionText });
                        setEditingCaptionId(null);
                      }}>Salvar</Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between text-xs mt-1">
                    <span className="text-gray-600 truncate flex-1 italic" title={p.caption || "Sem legenda"}>
                      {p.caption ? `💬 ${p.caption}` : "💬 Sem legenda (clique para editar)"}
                    </span>
                    <button
                      onClick={() => {
                        setEditingCaptionId(p.id);
                        setCaptionText(p.caption || "");
                      }}
                      className="text-[#1456d9] hover:underline ml-2 font-medium shrink-0"
                    >
                      {p.caption ? "Editar" : "Adicionar legenda"}
                    </button>
                  </div>
                )}

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (window.confirm("Deseja realmente excluir esta foto?")) {
                      deletePhotoMut.mutate({ id: p.id });
                    }
                  }}
                  disabled={deletePhotoMut.isPending}
                  className="absolute top-4 right-4 bg-red-600/90 hover:bg-red-700 text-white p-1.5 rounded-lg shadow transition opacity-90 group-hover:opacity-100"
                  title="Excluir foto"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-[#8390a7] mb-2">Manutenções ({maintenances.length})</p>
        {maintenances.length === 0 ? <p className="text-sm text-[#8390a7]">Nenhuma manutenção registrada.</p> : (
          <div className="space-y-3">
            {maintenances.map((m: any) => (
              <div key={m.id} className="rounded-xl border border-[#e7ebf2] p-4">
                <div className="flex items-center justify-between mb-2">
                  <Badge className={`rounded-full text-[11px] ${statusColor[m.status] || ""}`}>{statusLabel[m.status] || m.status}</Badge>
                  <span className="text-[11px] text-[#8390a7]">{new Date(m.createdAt).toLocaleDateString("pt-BR")}</span>
                </div>
                <p className="text-sm">{m.requestNote}</p>
                {m.scheduledAt && <p className="text-xs text-[#1456d9] mt-2">Agendada: {new Date(m.scheduledAt).toLocaleString("pt-BR")} — {m.location}</p>}
                {m.serviceDescription && <p className="text-xs mt-1 bg-[#f5f7fb] rounded-lg p-2">{m.serviceDescription}</p>}
                <MaintenancePhotos maintenanceId={m.id} />
                <Button size="sm" variant="outline" onClick={() => { setMaintenancePhotoId(m.id); maintenanceFileRef.current?.click(); }} className="mt-3 rounded-lg text-xs" disabled={uploadMaintenancePhotoMut.isPending}>Anexar foto</Button>
                {isAdmin && m.status === "pending" && (
                  <Button size="sm" onClick={() => { setScheduleId(m.id); setSchedForm({ scheduledAt: "", location: "", serviceDescription: "" }); }} className="mt-3 rounded-lg text-xs bg-[#1456d9] hover:bg-[#0f45b0] text-white">Agendar</Button>
                )}
                {isAdmin && m.status === "scheduled" && (
                  <Button size="sm" onClick={() => completeMut.mutate({ id: m.id })} className="mt-3 rounded-lg text-xs bg-[#159a78] hover:bg-[#117a5f] text-white">Marcar concluída</Button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <input ref={maintenanceFileRef} type="file" accept={IMAGE_FILE_ACCEPT} multiple className="hidden" onChange={handleMaintenancePhoto} />

      {/* Inline schedule form */}
      {scheduleId && (
        <div className="rounded-xl border-2 border-[#1456d9] p-4 space-y-3">
          <p className="font-semibold text-sm">Agendar manutenção #{scheduleId}</p>
          <div className="grid grid-cols-2 gap-3">
            <div><Label className="text-xs">Data e hora</Label><Input type="datetime-local" className="mt-1" value={schedForm.scheduledAt} onChange={e => setSchedForm(f => ({ ...f, scheduledAt: e.target.value }))} /></div>
            <div><Label className="text-xs">Local</Label><Input className="mt-1" value={schedForm.location} onChange={e => setSchedForm(f => ({ ...f, location: e.target.value }))} placeholder="Oficina / endereço" /></div>
          </div>
          <div><Label className="text-xs">Descrição do serviço</Label><Textarea className="mt-1" value={schedForm.serviceDescription} onChange={e => setSchedForm(f => ({ ...f, serviceDescription: e.target.value }))} rows={2} placeholder="O que será feito..." /></div>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => scheduleMut.mutate({ id: scheduleId, ...schedForm })} disabled={!schedForm.scheduledAt || scheduleMut.isPending} className="rounded-lg bg-[#1456d9] hover:bg-[#0f45b0] text-white text-xs">{scheduleMut.isPending ? "Salvando..." : "Confirmar agendamento"}</Button>
            <Button size="sm" variant="outline" onClick={() => setScheduleId(null)} className="rounded-lg text-xs">Cancelar</Button>
          </div>
        </div>
      )}
    </div>
  );
}


function MaintenancePhotos({ maintenanceId }: { maintenanceId: number }) {
  const [fullscreenIndex, setFullscreenIndex] = useState<number | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const utils = trpc.useUtils();
  const deletePhotoMut = trpc.photos.delete.useMutation({
    onSuccess: () => {
      utils.photos.list.invalidate({ entityType: "maintenance", entityId: maintenanceId });
      toast.success("Foto excluída com sucesso");
    },
    onError: (err) => toast.error(err.message || "Erro ao excluir foto"),
  });
  const { data: photos = [] } = trpc.photos.list.useQuery({ entityType: "maintenance", entityId: maintenanceId }, {
    enabled: isExpanded,
    staleTime: 60_000,
  });
  const photoUrls = photos.map((p: any) => p.url);

  return (
    <div className="mt-3">
      {!isExpanded ? (
        <Button type="button" variant="outline" size="sm" onClick={() => setIsExpanded(true)} className="rounded-lg text-xs text-[#1456d9]">
          Carregar fotos da manutenção
        </Button>
      ) : photos.length === 0 ? (
        <p className="text-xs text-[#8390a7]">Nenhuma foto anexada.</p>
      ) : (
        <>
          {fullscreenIndex !== null && (
            <ImageViewer
              src={photoUrls[fullscreenIndex]}
              images={photoUrls}
              currentIndex={fullscreenIndex}
              onClose={() => setFullscreenIndex(null)}
              onNavigate={(idx) => setFullscreenIndex(idx)}
            />
          )}
          <div className="grid grid-cols-2 gap-2">
            {photos.map((photo: any, idx: number) => (
              <div key={photo.id} className="relative group rounded-xl overflow-hidden border border-[#e7ebf2] bg-white p-2 shadow-sm">
                <div className="h-28 w-full flex items-center justify-center bg-[#f5f7fb] rounded-lg overflow-hidden cursor-pointer" onClick={() => setFullscreenIndex(idx)} title="Clique para ver em tela cheia">
                  <img
                    src={photo.url}
                    alt={`Foto da manutenção ${idx + 1}`}
                    className="h-full w-full object-cover rounded hover:scale-105 transition duration-200"
                    loading="lazy"
                    decoding="async"
                    width={320}
                    height={112}
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = "none";
                    }}
                  />
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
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
        </>
      )}
    </div>
  );
}
