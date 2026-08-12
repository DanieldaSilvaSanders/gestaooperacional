import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { MobileAppNav } from "@/components/MobileAppNav";
import { TopNav } from "@/components/TopNav";
import { CalendarDays, Camera, CarFront, ChevronLeft, Copy, Link2, MessageSquarePlus, Pencil, Plus, Settings2, Trash2, History } from "lucide-react";
import { ItemLogsModal } from "@/components/ItemLogsModal";
import { ImageViewer } from "@/components/ImageViewer";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";

export default function Vehicles() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const utils = trpc.useUtils();
  const [searchId, setSearchId] = useState("");
  const [searchText, setSearchText] = useState("");
  const [page, setPage] = useState(1);
  const { data: vehiclesData, isLoading } = trpc.vehicles.list.useQuery({ page, pageSize: 10, search: searchText || undefined, searchId: searchId || undefined });
  const vehiclesList = vehiclesData?.items ?? [];
  const totalPages = Math.ceil((vehiclesData?.total ?? 0) / 10) || 1;
  const filteredVehicles = vehiclesList;
  const { data: usersList = [] } = trpc.users.list.useQuery(undefined, { enabled: isAdmin });

  const createMut = trpc.vehicles.create.useMutation({ onSuccess: (data) => { utils.vehicles.list.invalidate(); setShowCreate(false); toast.success("Veículo cadastrado. Token: " + (data as any)?.accessToken); } });
  const updateMut = trpc.vehicles.update.useMutation({ onSuccess: () => { utils.vehicles.list.invalidate(); setEditId(null); toast.success("Veículo atualizado"); } });
  const deleteMut = trpc.vehicles.delete.useMutation({ onSuccess: () => { utils.vehicles.list.invalidate(); toast.success("Veículo removido"); } });
  const addNoteMut = trpc.vehicles.addNote.useMutation({ onSuccess: () => { utils.vehicles.list.invalidate(); setNoteId(null); toast.success("Observação adicionada"); } });
  const createMaintMut = trpc.vehicles.createMaintenance.useMutation({ onSuccess: () => { utils.vehicles.maintenances.invalidate(); setMaintVehicleId(null); toast.success("Manutenção solicitada"); } });
  const uploadMut = trpc.photos.upload.useMutation({
    onSuccess: () => {
      if (photoVehicleId) utils.vehicles.getPhotos.invalidate({ vehicleId: photoVehicleId });
      toast.success("Foto enviada");
      setPhotoVehicleId(null);
    },
    onError: (err) => toast.error(err.message || "Não foi possível enviar a foto."),
  });

  const [showCreate, setShowCreate] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [noteId, setNoteId] = useState<number | null>(null);
  const [maintVehicleId, setMaintVehicleId] = useState<number | null>(null);
  const [photoVehicleId, setPhotoVehicleId] = useState<number | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [historyTarget, setHistoryTarget] = useState<{ id: number; name: string } | null>(null);

  const [form, setForm] = useState({ technicianId: 0, plate: "", model: "", year: 0, notes: "" });
  const [noteText, setNoteText] = useState("");
  const [maintText, setMaintText] = useState("");
  const [fullscreenImg, setFullscreenImg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const openEdit = (v: any) => { setForm({ technicianId: v.technicianId, plate: v.plate, model: v.model, year: v.year ?? 0, notes: v.notes ?? "" }); setEditId(v.id); };
  const resetForm = () => setForm({ technicianId: 0, plate: "", model: "", year: 0, notes: "" });

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !photoVehicleId) return;
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = (reader.result as string).split(",")[1];
      uploadMut.mutate({ entityType: "vehicle", entityId: photoVehicleId, fileName: file.name, mimeType: file.type, base64 });
    };
    reader.readAsDataURL(file);
  };

  const detailVehicle = vehiclesList.find((v: any) => v.id === detailId);

  return (
    <div className="min-h-screen bg-[#f5f7fb]">
      <TopNav />
      <div className="p-6 md:p-10 max-w-[1500px] mx-auto pb-20">
        <MobileAppNav />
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

        {/* Barra de pesquisa por ID, modelo e placa */}
        <div className="bg-white p-4 rounded-2xl border border-[#e7ebf2] shadow-sm mb-6 flex flex-wrap gap-4 items-center">
          <div className="w-40">
            <Label className="text-xs text-[#8390a7] mb-1 block">Pesquisar por ID</Label>
            <Input placeholder="Ex: 2" value={searchId} onChange={e => setSearchId(e.target.value)} className="h-9 text-xs rounded-xl" />
          </div>
          <div className="flex-1 min-w-[200px]">
            <Label className="text-xs text-[#8390a7] mb-1 block">Pesquisar por modelo ou placa</Label>
            <Input placeholder="Ex: Strada ou ABC-1234..." value={searchText} onChange={e => setSearchText(e.target.value)} className="h-9 text-xs rounded-xl" />
          </div>
          {(searchId || searchText) && (
            <Button variant="ghost" size="sm" onClick={() => { setSearchId(""); setSearchText(""); }} className="text-xs text-[#159a78] mt-5">
              Limpar busca
            </Button>
          )}
        </div>

        {isLoading ? (
          <div className="grid place-items-center py-20"><div className="h-8 w-8 rounded-full border-4 border-[#dfe6f2] border-t-[#159a78] animate-spin" /></div>
        ) : filteredVehicles.length === 0 ? (
          <Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl">
            <CardContent className="py-16 text-center">
              <CarFront className="h-12 w-12 mx-auto text-[#c8d1e0] mb-4" />
              <p className="font-semibold text-lg">Nenhum veículo cadastrado</p>
              <p className="text-sm text-[#8390a7] mt-2">{isAdmin ? "Cadastre o primeiro veículo da frota." : "Nenhum veículo vinculado ao seu perfil."}</p>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl overflow-hidden">
            <CardContent className="p-0 overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="bg-[#f8fafd]">
                    <TableHead className="font-semibold text-[#4a5568]">Modelo</TableHead>
                    <TableHead className="font-semibold text-[#4a5568]">Placa</TableHead>
                    <TableHead className="font-semibold text-[#4a5568]">Ano</TableHead>
                    <TableHead className="font-semibold text-[#4a5568]">Status</TableHead>
                    <TableHead className="font-semibold text-[#4a5568]">Observações</TableHead>
                    {isAdmin && <TableHead className="font-semibold text-[#4a5568]">Técnico responsável</TableHead>}
                    {isAdmin && <TableHead className="font-semibold text-[#4a5568]">Acesso público</TableHead>}
                    <TableHead className="text-right font-semibold text-[#4a5568]">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredVehicles.map((v: any) => {
                    const assignedTech = usersList.find((u: any) => u.id === v.technicianId);
                    return (
                    <TableRow key={v.id} className="hover:bg-[#f8fafd] transition">
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold bg-[#e8f7f2] text-[#159a78] px-1.5 py-0.5 rounded">ID #{v.id}</span>
                          <span>{v.model}</span>
                        </div>
                      </TableCell>
                      <TableCell><Badge variant="outline" className="rounded-full font-mono">{v.plate}</Badge></TableCell>
                      <TableCell className="text-[#60708d]">{v.year || "—"}</TableCell>
                      <TableCell>
                        <Badge className={`rounded-full text-[11px] font-semibold ${v.technicianId && v.technicianId > 0 ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
                          {v.technicianId && v.technicianId > 0 ? "Em uso" : "Disponível — em estoque"}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-[150px] truncate text-sm text-[#60708d]">{v.notes || "—"}</TableCell>
                      {isAdmin && (
                        <TableCell>
                          <select
                            value={v.technicianId || ""}
                            onChange={(e) => updateMut.mutate({ id: v.id, technicianId: Number(e.target.value) || 0 })}
                            className="h-8 px-2 text-xs rounded-lg border border-[#e7ebf2] bg-white text-[#17243c]"
                          >
                            <option value="0">Sem técnico (Retirar)</option>
                            {usersList.filter((u: any) => u.role === "user").map((u: any) => (
                              <option key={u.id} value={u.id}>{u.name || "Técnico"}</option>
                            ))}
                          </select>
                        </TableCell>
                      )}
                      {isAdmin && (
                        <TableCell>
                          <button onClick={() => { navigator.clipboard.writeText(v.accessToken); toast.success("Token copiado"); }} className="flex items-center gap-1 text-xs text-[#1456d9] hover:underline">
                            <Copy className="h-3 w-3" /> Token
                          </button>
                        </TableCell>
                      )}
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => setHistoryTarget({ id: v.id, name: `${v.model} (${v.plate})` })} className="h-8 w-8 rounded-lg hover:bg-[#f3e8ff] grid place-items-center transition" title="Histórico de movimentações"><History className="h-4 w-4 text-[#7c3aed]" /></button>
                          <button onClick={() => setDetailId(v.id)} className="h-8 w-8 rounded-lg hover:bg-[#e8f7f2] grid place-items-center transition" title="Detalhes"><Settings2 className="h-4 w-4 text-[#159a78]" /></button>
                          <button onClick={() => { setNoteId(v.id); setNoteText(""); }} className="h-8 w-8 rounded-lg hover:bg-[#e8efff] grid place-items-center transition" title="Observação"><MessageSquarePlus className="h-4 w-4 text-[#1456d9]" /></button>
                          <button onClick={() => { setPhotoVehicleId(v.id); fileRef.current?.click(); }} className="h-8 w-8 rounded-lg hover:bg-[#f3e8ff] grid place-items-center transition" title="Foto"><Camera className="h-4 w-4 text-[#7c3aed]" /></button>
                          <button onClick={() => setMaintVehicleId(v.id)} className="h-8 w-8 rounded-lg hover:bg-[#fff3dc] grid place-items-center transition" title="Manutenção"><CalendarDays className="h-4 w-4 text-[#d38b13]" /></button>
                          {isAdmin && <button onClick={() => openEdit(v)} className="h-8 w-8 rounded-lg hover:bg-[#fff3dc] grid place-items-center transition" title="Editar"><Pencil className="h-4 w-4 text-[#d38b13]" /></button>}
                          {isAdmin && <button onClick={() => { if (confirm("Remover este veículo?")) deleteMut.mutate({ id: v.id }); }} className="h-8 w-8 rounded-lg hover:bg-[#fde8ee] grid place-items-center transition" title="Excluir"><Trash2 className="h-4 w-4 text-[#c64b68]" /></button>}
                        </div>
                      </TableCell>
                    </TableRow>
                  );})}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        )}
        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-4 mt-4 bg-white p-4 rounded-2xl border border-[#e7ebf2] shadow-sm">
            <p className="text-xs text-[#8390a7]">Página {page} de {totalPages} (Total: {vehiclesData?.total ?? 0} veículos)</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setPage(p => Math.max(p - 1, 1))} disabled={page === 1}>Anterior</Button>
              <Button variant="outline" size="sm" onClick={() => setPage(p => Math.min(p + 1, totalPages))} disabled={!vehiclesData?.hasNextPage && page >= totalPages}>Próxima</Button>
            </div>
          </div>
        )}

        <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />

        {historyTarget && (
          <ItemLogsModal
            itemType="vehicle"
            itemId={historyTarget.id}
            itemName={historyTarget.name}
            isOpen={true}
            onClose={() => setHistoryTarget(null)}
          />
        )}

        {/* Dialog: Criar veículo */}
        <Dialog open={showCreate} onOpenChange={setShowCreate}>
          <DialogContent className="sm:max-w-lg rounded-2xl">
            <DialogHeader><DialogTitle>Cadastrar veículo</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-2">
              {isAdmin && usersList.length > 0 && (
                <div><Label>Técnico responsável</Label>
                  <Select value={String(form.technicianId || "")} onValueChange={v => setForm(f => ({ ...f, technicianId: Number(v) }))}>
                    <SelectTrigger className="mt-1"><SelectValue placeholder="Selecione" /></SelectTrigger>
                    <SelectContent>{usersList.filter((u: any) => u.role === "user").map((u: any) => <SelectItem key={u.id} value={String(u.id)}>{u.name || u.email}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Modelo</Label><Input className="mt-1" value={form.model} onChange={e => setForm(f => ({ ...f, model: e.target.value }))} placeholder="Ex: Fiat Strada" /></div>
                <div><Label>Placa</Label><Input className="mt-1" value={form.plate} onChange={e => setForm(f => ({ ...f, plate: e.target.value }))} placeholder="ABC-1D23" /></div>
              </div>
              <div><Label>Ano</Label><Input type="number" className="mt-1" value={form.year || ""} onChange={e => setForm(f => ({ ...f, year: Number(e.target.value) }))} placeholder="2024" /></div>
              <div><Label>Observações iniciais</Label><Textarea className="mt-1" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} /></div>
              <Button onClick={() => createMut.mutate({ technicianId: form.technicianId, plate: form.plate, model: form.model, year: form.year || undefined, notes: form.notes || undefined })} disabled={!form.plate || !form.model || !form.technicianId || createMut.isPending} className="w-full rounded-xl bg-[#159a78] hover:bg-[#117a5f] text-white font-semibold">
                {createMut.isPending ? "Salvando..." : "Cadastrar veículo"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Dialog: Editar veículo */}
        <Dialog open={editId !== null} onOpenChange={() => setEditId(null)}>
          <DialogContent className="sm:max-w-lg rounded-2xl">
            <DialogHeader><DialogTitle>Editar veículo</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-2">
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Modelo</Label><Input className="mt-1" value={form.model} onChange={e => setForm(f => ({ ...f, model: e.target.value }))} /></div>
                <div><Label>Placa</Label><Input className="mt-1" value={form.plate} onChange={e => setForm(f => ({ ...f, plate: e.target.value }))} /></div>
              </div>
              <div><Label>Ano</Label><Input type="number" className="mt-1" value={form.year || ""} onChange={e => setForm(f => ({ ...f, year: Number(e.target.value) }))} /></div>
              <div><Label>Observações</Label><Textarea className="mt-1" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} /></div>
              <Button onClick={() => editId && updateMut.mutate({ id: editId, plate: form.plate, model: form.model, year: form.year || undefined, notes: form.notes || undefined })} disabled={updateMut.isPending} className="w-full rounded-xl bg-[#159a78] hover:bg-[#117a5f] text-white font-semibold">
                {updateMut.isPending ? "Salvando..." : "Salvar alterações"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Dialog: Observação */}
        <Dialog open={noteId !== null} onOpenChange={() => setNoteId(null)}>
          <DialogContent className="sm:max-w-md rounded-2xl">
            <DialogHeader><DialogTitle>Adicionar observação</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-2">
              <Textarea value={noteText} onChange={e => setNoteText(e.target.value)} placeholder="Escreva sua observação sobre este veículo..." rows={4} />
              <Button onClick={() => noteId && addNoteMut.mutate({ id: noteId, note: noteText })} disabled={!noteText.trim() || addNoteMut.isPending} className="w-full rounded-xl bg-[#1456d9] hover:bg-[#0f45b0] text-white font-semibold">
                {addNoteMut.isPending ? "Enviando..." : "Enviar observação"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Dialog: Solicitar manutenção */}
        <Dialog open={maintVehicleId !== null} onOpenChange={() => setMaintVehicleId(null)}>
          <DialogContent className="sm:max-w-md rounded-2xl">
            <DialogHeader><DialogTitle>Solicitar manutenção</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-2">
              <Textarea value={maintText} onChange={e => setMaintText(e.target.value)} placeholder="Descreva o problema ou necessidade de manutenção..." rows={4} />
              <Button onClick={() => maintVehicleId && createMaintMut.mutate({ vehicleId: maintVehicleId, requestNote: maintText })} disabled={!maintText.trim() || createMaintMut.isPending} className="w-full rounded-xl bg-[#d38b13] hover:bg-[#b87710] text-white font-semibold">
                {createMaintMut.isPending ? "Enviando..." : "Solicitar manutenção"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Dialog: Detalhes do veículo */}
        <Dialog open={detailId !== null} onOpenChange={() => setDetailId(null)}>
          <DialogContent className="sm:max-w-2xl rounded-2xl max-h-[85vh] overflow-y-auto">
            <DialogHeader><DialogTitle>Detalhes — {detailVehicle?.model} ({detailVehicle?.plate})</DialogTitle></DialogHeader>
            {detailVehicle && <VehicleDetail vehicle={detailVehicle} isAdmin={isAdmin} />}
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}

function VehicleDetail({ vehicle, isAdmin }: { vehicle: any; isAdmin: boolean }) {
  const [fullscreenImg, setFullscreenImg] = useState<string | null>(null);
  const { data: photos = [] } = trpc.vehicles.getPhotos.useQuery({ vehicleId: vehicle.id });
  const { data: maintenances = [] } = trpc.vehicles.maintenances.useQuery({ vehicleId: vehicle.id });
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
  const maintenanceFileRef = useRef<HTMLInputElement>(null);
  const uploadMaintenancePhotoMut = trpc.photos.upload.useMutation({
    onSuccess: () => { if (maintenancePhotoId) utils.photos.list.invalidate({ entityType: "maintenance", entityId: maintenancePhotoId }); toast.success("Foto da manutenção enviada"); setMaintenancePhotoId(null); },
    onError: (error) => toast.error(error.message || "Não foi possível enviar a foto."),
  });

  const handleMaintenancePhoto = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !maintenancePhotoId) return;
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = (reader.result as string).split(",")[1];
      uploadMaintenancePhotoMut.mutate({ entityType: "maintenance", entityId: maintenancePhotoId, fileName: file.name, mimeType: file.type, base64 });
    };
    reader.readAsDataURL(file);
    event.target.value = "";
  };

  const statusLabel: Record<string, string> = { pending: "Pendente", scheduled: "Agendada", completed: "Concluída", rejected: "Recusada", review: "Em análise" };
  const statusColor: Record<string, string> = { pending: "bg-amber-100 text-amber-700", scheduled: "bg-blue-100 text-blue-700", completed: "bg-green-100 text-green-700", rejected: "bg-red-100 text-red-700", review: "bg-purple-100 text-purple-700" };

  return (
    <div className="space-y-6 mt-4">
      <ImageViewer src={fullscreenImg} onClose={() => setFullscreenImg(null)} />
      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-[#8390a7] mb-2">Informações</p>
        <div className="grid grid-cols-3 gap-4 text-sm">
          <div><span className="text-[#8390a7]">Placa:</span> <strong>{vehicle.plate}</strong></div>
          <div><span className="text-[#8390a7]">Modelo:</span> <strong>{vehicle.model}</strong></div>
          <div><span className="text-[#8390a7]">Ano:</span> <strong>{vehicle.year || "—"}</strong></div>
        </div>
        {vehicle.notes && (
          <div className="mt-3 flex items-start justify-between bg-[#f5f7fb] rounded-xl p-3">
            <p className="text-sm whitespace-pre-wrap">{vehicle.notes}</p>
            <Button
              size="sm"
              variant="ghost"
              className="text-red-600 hover:text-red-700 hover:bg-red-50 text-xs h-7 ml-2 shrink-0"
              onClick={() => {
                if (window.confirm("Deseja realmente remover as observações deste veículo?")) {
                  clearNotesMut.mutate({ id: vehicle.id });
                }
              }}
            >
              Remover observações
            </Button>
          </div>
        )}
      </div>

      <div>
        <p className="text-xs font-bold uppercase tracking-wider text-[#8390a7] mb-2">Fotos ({photos.length})</p>
        {photos.length === 0 ? <p className="text-sm text-[#8390a7]">Nenhuma foto anexada.</p> : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {photos.map((p: any) => (
              <div key={p.id} className="relative group rounded-xl overflow-hidden border border-[#e7ebf2] bg-white p-1">
                <div className="h-32 w-full flex items-center justify-center bg-[#f5f7fb] rounded-lg overflow-hidden cursor-pointer" onClick={() => setFullscreenImg(p.url)} title="Clique para ver em tela cheia">
                  <img src={p.url} alt="Foto do veículo" className="max-h-full max-w-full object-contain rounded hover:scale-105 transition" loading="lazy" />
                </div>
                <button
                  onClick={() => {
                    if (window.confirm("Deseja realmente excluir esta foto?")) {
                      deletePhotoMut.mutate({ id: p.id });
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

      <input ref={maintenanceFileRef} type="file" accept="image/*" className="hidden" onChange={handleMaintenancePhoto} />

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
  const [fullscreenImg, setFullscreenImg] = useState<string | null>(null);
  const utils = trpc.useUtils();
  const deletePhotoMut = trpc.photos.delete.useMutation({
    onSuccess: () => {
      utils.photos.list.invalidate({ entityType: "maintenance", entityId: maintenanceId });
      toast.success("Foto excluída com sucesso");
    },
    onError: (err) => toast.error(err.message || "Erro ao excluir foto"),
  });
  const { data: photos = [] } = trpc.photos.list.useQuery({ entityType: "maintenance", entityId: maintenanceId });
  if (photos.length === 0) return null;
  return (
    <div className="mt-3 grid grid-cols-2 gap-2">
      <ImageViewer src={fullscreenImg} onClose={() => setFullscreenImg(null)} />
      {photos.map((photo: any) => (
        <div key={photo.id} className="relative group rounded-xl overflow-hidden border border-[#e7ebf2] bg-white p-1">
          <div className="h-28 w-full flex items-center justify-center bg-[#f5f7fb] rounded-lg overflow-hidden cursor-pointer" onClick={() => setFullscreenImg(photo.url)} title="Clique para ver em tela cheia">
            <img src={photo.url} alt="Foto da manutenção" className="max-h-full max-w-full object-contain rounded hover:scale-105 transition" loading="lazy" />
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
