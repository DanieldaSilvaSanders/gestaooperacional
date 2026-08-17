import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { formatDateOnly, toDateInputValue } from "@/lib/dateUtils";
import { renderOnCallScheduleToPng } from "@/lib/onCallImageExport";
import { TopNav } from "@/components/TopNav";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { ArrowLeftRight, CalendarDays, ChevronLeft, MessageSquarePlus, Plus, Clock, CheckCircle2, XCircle, AlertCircle, Pencil, Phone, Save, UserPlus, Trash2, ImageIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useLocation } from "wouter";

export default function OnCall() {
  const { user } = useAuth();
  const remoteManagerId = typeof window !== "undefined" ? sessionStorage.getItem("remote_manager_id") : null;
  const remoteManagerName = typeof window !== "undefined" ? sessionStorage.getItem("remote_manager_name") : null;
  const numericRemoteId = remoteManagerId ? Number(remoteManagerId) : undefined;
  const isRemote = !!numericRemoteId;

  const [, setLocation] = useLocation();
  const isAdmin = user?.role === "admin" || isRemote;
  const utils = trpc.useUtils();

  const { data: schedules = [], isLoading } = trpc.onCall.list.useQuery(numericRemoteId ? { managerId: numericRemoteId } : undefined);
  const { data: swapReqs = [] } = trpc.onCall.swapRequests.useQuery(numericRemoteId ? { managerId: numericRemoteId } : undefined);
  const { data: allUsers = [] } = trpc.users.list.useQuery(numericRemoteId ? { managerId: numericRemoteId } : undefined);

  const createMut = trpc.onCall.create.useMutation({ onSuccess: () => { utils.onCall.list.invalidate(); toast.success("Escala cadastrada"); setShowCreate(false); }, onError: (error) => toast.error(error.message) });
  const deleteMut = trpc.onCall.delete.useMutation({ onSuccess: () => { utils.onCall.list.invalidate(); toast.success("Escala removida"); } });
  const addNoteMut = trpc.onCall.addNote.useMutation({ onSuccess: () => { utils.onCall.list.invalidate(); toast.success("Observação adicionada"); setNoteDialog(null); } });
  const swapMut = trpc.onCall.requestSwap.useMutation({ onSuccess: () => { utils.onCall.swapRequests.invalidate(); toast.success("Solicitação enviada ao gestor com sucesso"); setSwapDialog(null); }, onError: (error) => toast.error(error.message || "Erro ao enviar solicitação") });
  const editSwapMut = trpc.onCall.updateSwapRequest.useMutation({ onSuccess: async () => { await Promise.all([utils.onCall.swapRequests.invalidate(), utils.onCall.list.invalidate(), utils.requests.list.invalidate()]); toast.success("Solicitação atualizada"); setEditDialogOpen(false); }, onError: (error) => toast.error(error.message) });
  const statusMut = trpc.requests.updateStatus.useMutation({ onSuccess: () => { utils.onCall.list.invalidate(); utils.onCall.swapRequests.invalidate(); utils.requests.list.invalidate(); toast.success("Status atualizado"); }, onError: (error) => toast.error(error.message) });
  const createDayMut = trpc.onCall.create.useMutation({ onSuccess: async () => { await utils.onCall.list.invalidate(); toast.success("Técnico adicionado ao dia"); }, onError: (error) => toast.error(error.message) });
  const updateTechnicianMut = trpc.users.update.useMutation({ onSuccess: async () => { await utils.users.list.invalidate(); setTechnicianEdits({}); toast.success("Cadastro do técnico atualizado"); }, onError: (error) => toast.error(error.message) });

  const [showCreate, setShowCreate] = useState(false);
  const [noteDialog, setNoteDialog] = useState<number | null>(null);
  const [swapDialog, setSwapDialog] = useState<number | null>(null);
  const [editRequest, setEditRequest] = useState<any | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [form, setForm] = useState({ technicianId: "", day: "", shift: "Sobreaviso", notes: "" });
  const [swapForm, setSwapForm] = useState({ mode: "cancel" as "cancel" | "swap", reason: "", targetDate: "", swapWithTechnicianId: "" });
  const [calendarDate, setCalendarDate] = useState(() => new Date());
  const [selectedTechnicianByDate, setSelectedTechnicianByDate] = useState<Record<string, string>>({});
  const [technicianEdits, setTechnicianEdits] = useState<Record<number, { name: string; phone: string }>>({});
  const [isExportCopied, setIsExportCopied] = useState(false);

  const technicians = allUsers.filter((u: any) => u.role === "user");
  const techMap = Object.fromEntries(allUsers.map((u: any) => [u.id, u.name || `Técnico #${u.id}`]));
  const calendarInputValue = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  const getTechnicianEdit = (technician: any) => technicianEdits[technician.id] ?? { name: technician.name ?? "", phone: technician.phone ?? "" };

  useEffect(() => {
    if (editDialogOpen || !editRequest) return;
    const timer = window.setTimeout(() => setEditRequest(null), 240);
    return () => window.clearTimeout(timer);
  }, [editDialogOpen, editRequest]);
  const openEditRequest = (request: any) => {
    setSwapDialog(null);
    setEditRequest(request);
    setEditDialogOpen(true);
    setSwapForm({
      mode: request.swapWithTechnicianId ? "swap" : "cancel",
      reason: request.reason ?? "",
      targetDate: toDateInputValue(request.targetDate),
      swapWithTechnicianId: request.swapWithTechnicianId ? String(request.swapWithTechnicianId) : "",
    });
  };

  const monthStart = new Date(calendarDate.getFullYear(), calendarDate.getMonth(), 1);
  const monthDays = new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 0).getDate();
  const leadingDays = monthStart.getDay();
  const totalCalendarCells = Math.ceil((leadingDays + monthDays) / 7) * 7;
  const monthCells = Array.from({ length: totalCalendarCells }, (_, index) => index < leadingDays || index >= leadingDays + monthDays ? null : new Date(calendarDate.getFullYear(), calendarDate.getMonth(), index - leadingDays + 1));
  const monthScheduleDates = Array.from({ length: monthDays }, (_, index) => new Date(calendarDate.getFullYear(), calendarDate.getMonth(), index + 1));
  const monthLabel = calendarDate.toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
  const schedulesForDay = (day: Date | null) => day
    ? schedules.filter((schedule: any) => toDateInputValue(schedule.day) === calendarInputValue(day))
    : [];

  const handleCopyMonthExport = async () => {
    let image: Blob;
    try {
      image = await renderOnCallScheduleToPng(calendarDate, schedules, techMap);
    } catch {
      toast.error("Não foi possível gerar a imagem da escala. Tente novamente.");
      return;
    }

    try {
      const ClipboardItemConstructor = globalThis.ClipboardItem;
      if (!navigator.clipboard?.write || !ClipboardItemConstructor) throw new Error("clipboard-image-not-supported");
      await navigator.clipboard.write([new ClipboardItemConstructor({ "image/png": image })]);
      setIsExportCopied(true);
      toast.success("Imagem da escala copiada. Agora é só colar no WhatsApp.");
      window.setTimeout(() => setIsExportCopied(false), 2200);
    } catch {
      const url = URL.createObjectURL(image);
      const link = document.createElement("a");
      link.href = url;
      link.download = `escala-sobreaviso-${calendarDate.getFullYear()}-${String(calendarDate.getMonth() + 1).padStart(2, "0")}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Seu navegador não permitiu copiar a imagem diretamente. O PNG foi baixado para você anexar no WhatsApp.");
    }
  };

  const statusBadge = (s: string) => {
    switch (s) {
      case "approved": return <Badge className="bg-emerald-100 text-emerald-700 border-0"><CheckCircle2 className="h-3 w-3 mr-1" />Aprovada</Badge>;
      case "rejected": return <Badge className="bg-red-100 text-red-700 border-0"><XCircle className="h-3 w-3 mr-1" />Recusada</Badge>;
      case "review": return <Badge className="bg-amber-100 text-amber-700 border-0"><AlertCircle className="h-3 w-3 mr-1" />Em análise</Badge>;
      default: return <Badge className="bg-blue-100 text-blue-700 border-0"><Clock className="h-3 w-3 mr-1" />Pendente</Badge>;
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f7fb]">
      <TopNav />
      <div className="p-6 md:p-10 max-w-[1500px] mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <div className="flex items-center gap-3">
          <button onClick={() => setLocation("/")} className="h-9 w-9 rounded-xl border border-[#e2e8f0] bg-white grid place-items-center hover:bg-[#f1f5f9] transition"><ChevronLeft className="h-4 w-4 text-[#475569]" /></button>
          <div className="h-11 w-11 rounded-xl bg-amber-100 grid place-items-center"><CalendarDays className="h-5 w-5 text-amber-600" /></div>
          <div>
            <p className="text-[10px] font-bold tracking-[.18em] text-amber-600 uppercase">Escala</p>
            <h1 className="text-2xl font-bold text-[#17243c] tracking-tight">Tabela de Sobreaviso</h1>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {isAdmin && (
            <Button type="button" variant="outline" onClick={handleCopyMonthExport} className="border-[#cbd5e1] bg-white text-[#1456d9] hover:bg-[#eff6ff]">
              <ImageIcon className="mr-2 h-4 w-4" />{isExportCopied ? "Imagem copiada" : "Copiar tabela como imagem"}
            </Button>
          )}
          {isAdmin && (
            <Button onClick={() => setShowCreate(true)} className="bg-[#d9f36a] text-[#10213f] hover:bg-[#c8e254] font-semibold shadow-none">
              <Plus className="h-4 w-4 mr-2" />Nova escala
            </Button>
          )}
        </div>
      </div>
      <p className="mb-6 text-sm text-[#64748b]">{isAdmin ? "Gerencie as escalas de sobreaviso da equipe e baixe a tabela mensal como imagem para compartilhar no WhatsApp." : "Consulte quem está de sobreaviso em cada dia antes de solicitar ou combinar uma troca."}</p>

      <Card className="mb-8 overflow-hidden rounded-none border border-[#aeb7c2] bg-white shadow-sm">
        <CardHeader className="border-b-0 p-0">
          <div className="flex items-center justify-between px-4 py-3 sm:px-6">
            <Button size="sm" variant="outline" onClick={() => setCalendarDate(new Date(calendarDate.getFullYear(), calendarDate.getMonth() - 1, 1))} aria-label="Mês anterior" className="h-9 w-9 border-[#cbd5df] p-0 text-lg">‹</Button>
            <CardTitle className="text-center text-xl font-black uppercase tracking-tight text-[#111827] sm:text-2xl">Tabela de plantão {calendarDate.getFullYear()}</CardTitle>
            <Button size="sm" variant="outline" onClick={() => setCalendarDate(new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1, 1))} aria-label="Próximo mês" className="h-9 w-9 border-[#cbd5df] p-0 text-lg">›</Button>
          </div>
          <div className="bg-[#12d400] px-4 py-3 text-center text-2xl font-black uppercase tracking-wide text-white sm:py-4 sm:text-4xl">{calendarDate.toLocaleDateString("pt-BR", { month: "long" })}</div>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <div className="min-w-[850px]">
            <div className="grid grid-cols-7 border-b border-[#aeb7c2] bg-[#f1f3f5] text-center text-[10px] font-black uppercase text-[#1f2937] sm:text-sm">
              {["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"].map((day) => <div key={day} className="border-r border-[#aeb7c2] px-1 py-2 last:border-r-0">{day}</div>)}
            </div>
            <div className="grid grid-cols-7">
              {monthCells.map((day, index) => {
                const daySchedules = day ? schedulesForDay(day) : [];
                const dateKey = day ? calendarInputValue(day) : "";
                const assignedIds = new Set(daySchedules.map((s: any) => s.technicianId));
                return (
                  <div key={day?.toISOString() ?? `empty-${index}`} className={`min-h-[110px] border-b border-r border-[#aeb7c2] sm:min-h-[135px] flex flex-col ${day ? "bg-[#e8f5ff]" : "bg-white"}`}>
                    {day && (
                      <>
                        <div className="border-b border-[#d2dbe4] bg-white px-2 py-1 flex items-center justify-between text-xs font-semibold italic text-[#374151] sm:text-sm">
                          <span>Dia {day.getDate()}</span>
                        </div>
                        <div className="p-1 sm:p-2 flex-1 flex flex-col justify-between gap-1">
                          <div className="space-y-1">
                            {daySchedules.map((schedule: any) => (
                              <div key={schedule.id} className="group flex items-center justify-between bg-white/90 border border-[#cbd5e1] rounded px-1.5 py-1 text-[10px] font-black uppercase text-black sm:text-xs">
                                <span className="truncate">{techMap[schedule.technicianId] || `Técnico #${schedule.technicianId}`}</span>
                                {isAdmin && (
                                  <button type="button" title="Remover" className="text-red-500 hover:text-red-700 ml-1 opacity-80 group-hover:opacity-100" onClick={(e) => { e.stopPropagation(); deleteMut.mutate({ id: schedule.id }); }}>
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                )}
                              </div>
                            ))}
                          </div>
                          {isAdmin ? (
                            <div className="mt-1">
                              <Select value="none" onValueChange={(val) => {
                                if (val && val !== "none") {
                                  createDayMut.mutate({ technicianId: Number(val), day: dateKey, shift: "Sobreaviso" });
                                }
                              }}>
                                <SelectTrigger className="h-7 w-full text-[10px] bg-white border-[#cbd5df] px-1 text-slate-700 font-medium">
                                  <SelectValue placeholder="+ Adicionar" />
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="none">Selecione o técnico</SelectItem>
                                  {technicians.filter((t: any) => !assignedIds.has(t.id)).map((t: any) => (
                                    <SelectItem key={t.id} value={String(t.id)}>{t.name}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          ) : daySchedules.length === 0 ? (
                            <span className="text-[10px] font-semibold text-[#94a3b8] text-center my-auto">Sem plantão</span>
                          ) : null}
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </CardContent>
      </Card>

      {isAdmin && (
        <Card className="mb-8 border-0 shadow-sm">
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base font-semibold text-[#17243c]"><Pencil className="h-4 w-4 text-[#1456d9]" />Editar dias e técnicos</CardTitle>
            <p className="text-sm text-[#64748b]">Adicione ou retire técnicos de cada dia. Os nomes e contatos permanecem editáveis nesta área administrativa.</p>
          </CardHeader>
          <CardContent className="space-y-3">
            {monthScheduleDates.map((day) => {
              const dateKey = calendarInputValue(day);
              const daySchedules = schedulesForDay(day);
              const assignedTechnicianIds = new Set(daySchedules.map((schedule: any) => schedule.technicianId));
              const selectedTechnician = selectedTechnicianByDate[dateKey] ?? "none";
              const selectedAlreadyAssigned = selectedTechnician !== "none" && assignedTechnicianIds.has(Number(selectedTechnician));
              return (
                <div key={dateKey} className="grid gap-3 rounded-xl border border-[#e2e8f0] bg-[#f8fafc] p-3 md:grid-cols-[150px_1fr_260px] md:items-center">
                  <div>
                    <p className="text-sm font-bold text-[#17243c]">{day.toLocaleDateString("pt-BR")}</p>
                    <p className="text-xs text-[#64748b]">{daySchedules.length} técnico(s) cadastrado(s)</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {daySchedules.length === 0 ? <span className="text-xs text-[#94a3b8]">Nenhum técnico neste dia.</span> : daySchedules.map((schedule: any) => (
                      <span key={schedule.id} className="inline-flex items-center gap-2 rounded-full border border-[#cbdaf8] bg-white px-3 py-1.5 text-xs font-semibold text-[#1456d9]">
                        {techMap[schedule.technicianId] || `Técnico #${schedule.technicianId}`}
                        <button type="button" aria-label={`Retirar ${techMap[schedule.technicianId] || "técnico"} do dia`} className="text-red-500 hover:text-red-700" onClick={() => deleteMut.mutate({ id: schedule.id })}><Trash2 className="h-3.5 w-3.5" /></button>
                      </span>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <Select value={selectedTechnician} onValueChange={(value) => setSelectedTechnicianByDate((current) => ({ ...current, [dateKey]: value }))}>
                      <SelectTrigger className="min-w-0 flex-1 bg-white"><SelectValue placeholder="Selecionar técnico" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Selecionar técnico</SelectItem>
                        {technicians.filter((technician: any) => !assignedTechnicianIds.has(technician.id)).map((technician: any) => <SelectItem key={technician.id} value={String(technician.id)}>{technician.name || `Técnico #${technician.id}`}</SelectItem>)}
                      </SelectContent>
                    </Select>
                    <Button type="button" size="sm" className="shrink-0 bg-[#1456d9] text-white hover:bg-[#0f3fa8]" disabled={selectedTechnician === "none" || selectedAlreadyAssigned || createDayMut.isPending} onClick={() => createDayMut.mutate({ technicianId: Number(selectedTechnician), day: dateKey, shift: "Sobreaviso" })}><UserPlus className="h-4 w-4" /></Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
          <div className="border-t border-[#e2e8f0] px-6 py-5">
            <div className="mb-4 flex items-center gap-2"><Phone className="h-4 w-4 text-[#1456d9]" /><h3 className="text-sm font-bold text-[#17243c]">Cadastro dos técnicos e celulares</h3></div>
            <p className="mb-4 text-xs text-[#64748b]">Atualize o nome exibido e o número de celular. O celular fica somente neste cadastro e não aparece na tabela de plantão.</p>
            <div className="grid gap-3 md:grid-cols-2">
              {technicians.map((technician: any) => {
                const edit = getTechnicianEdit(technician);
                return (
                  <div key={technician.id} className="rounded-xl border border-[#e2e8f0] bg-white p-3">
                    <p className="mb-3 text-xs font-bold uppercase tracking-wide text-[#64748b]">Técnico #{technician.id}</p>
                    <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                      <div className="space-y-1"><Label className="text-xs">Nome</Label><Input value={edit.name} onChange={(event) => setTechnicianEdits((current) => ({ ...current, [technician.id]: { ...edit, name: event.target.value } }))} /></div>
                      <div className="space-y-1"><Label className="text-xs">Celular</Label><Input value={edit.phone} onChange={(event) => setTechnicianEdits((current) => ({ ...current, [technician.id]: { ...edit, phone: event.target.value } }))} placeholder="(00) 00000-0000" /></div>
                      <Button type="button" size="sm" variant="outline" className="gap-1" disabled={edit.name.trim().length < 2 || updateTechnicianMut.isPending} onClick={() => updateTechnicianMut.mutate({ id: technician.id, name: edit.name.trim(), phone: edit.phone.trim() })}><Save className="h-3.5 w-3.5" />Salvar</Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </Card>
      )}

      {/* Schedules Table */}
      <Card className="border-0 shadow-sm mb-8">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold text-[#17243c]">{isAdmin ? "Escalas cadastradas" : "Escala da equipe"}</CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="py-12 text-center text-sm text-[#94a3b8]">Carregando...</div>
          ) : schedules.length === 0 ? (
            <div className="py-16 text-center">
              <CalendarDays className="h-10 w-10 mx-auto text-[#cbd5e1] mb-3" />
              <p className="font-semibold text-[#17243c]">Nenhuma escala cadastrada</p>
              <p className="text-sm text-[#94a3b8]">{isAdmin ? "Cadastre a primeira escala de sobreaviso." : "Nenhuma escala atribuída a você."}</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#e2e8f0]">
                    <th className="text-left py-3 px-3 font-medium text-[#64748b]">Data</th>
                    <th className="text-left py-3 px-3 font-medium text-[#64748b]">Turno</th>
                    <th className="text-left py-3 px-3 font-medium text-[#64748b]">Observações</th>
                    <th className="text-right py-3 px-3 font-medium text-[#64748b]">Ações</th>
                  </tr>
                </thead>
                <tbody>
                  {schedules.map((s: any) => (
                    <tr key={s.id} className="border-b border-[#f1f5f9] hover:bg-[#f8fafc] transition">
                      <td className="py-3 px-3 font-medium text-[#17243c]">{formatDateOnly(s.day)}</td>
                      <td className="py-3 px-3"><Badge variant="outline" className="text-xs">{s.shift}</Badge></td>
                      <td className="py-3 px-3 text-[#64748b] max-w-[200px] truncate">{s.notes || "—"}</td>
                      <td className="py-3 px-3 text-right space-x-1">
                        <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => { setNoteDialog(s.id); setNoteText(""); }}>
                          <MessageSquarePlus className="h-3.5 w-3.5 mr-1" />Obs.
                        </Button>
                        {!isAdmin && s.technicianId === user?.id && (
                          <Button size="sm" variant="ghost" className="h-8 text-xs text-amber-600 hover:text-amber-700" onClick={() => { setSwapDialog(s.id); setSwapForm({ mode: "cancel", reason: "", targetDate: "", swapWithTechnicianId: "" }); }}>
                            <ArrowLeftRight className="h-3.5 w-3.5 mr-1" />Trocar
                          </Button>
                        )}
                        {isAdmin && (
                          <Button size="sm" variant="ghost" className="h-8 text-xs text-red-500 hover:text-red-600" onClick={() => { if (confirm("Remover esta escala?")) deleteMut.mutate({ id: s.id }); }}>
                            Excluir
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Swap Requests Section */}
      <Card className="border-0 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold text-[#17243c]">Solicitações de troca</CardTitle>
        </CardHeader>
        <CardContent>
          {swapReqs.length === 0 ? (
            <div className="py-10 text-center">
              <ArrowLeftRight className="h-8 w-8 mx-auto text-[#cbd5e1] mb-2" />
              <p className="text-sm text-[#94a3b8]">Nenhuma solicitação de troca registrada.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {swapReqs.map((r: any) => (
                <div key={r.id} className="flex items-center justify-between p-4 rounded-xl bg-[#f8fafc] border border-[#e2e8f0]">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      {statusBadge(r.status)}
                      <span className="text-xs text-[#64748b]">{new Date(r.createdAt).toLocaleDateString("pt-BR")}</span>
                    </div>
                    <p className="text-sm text-[#17243c]">Solicitação de troca de plantão</p>
                    <p className="text-xs text-[#64748b]">Motivo: {r.reason}</p>
                    {r.swapWithTechnicianId ? <p className="text-xs text-[#64748b]">Modalidade: Inversão com outro técnico</p> : <p className="text-xs text-[#64748b]">Modalidade: Cancelamento do sobreaviso do dia</p>}
                    {r.targetDate && <p className="text-xs text-[#64748b]">Data desejada: {formatDateOnly(r.targetDate)}</p>}
                    {r.responseNote && <p className="text-xs text-[#475569] mt-1 italic">Resposta: {r.responseNote}</p>}
                  </div>
                  {!isAdmin && r.status === "pending" && (
                    <Button size="sm" variant="outline" className="h-8 shrink-0 text-xs text-[#1456d9] border-[#cbdaf8] hover:bg-[#eef4ff]" onClick={() => openEditRequest(r)}>
                      <Pencil className="h-3.5 w-3.5 mr-1" />Editar
                    </Button>
                  )}
                  {isAdmin && (r.status === "pending" || r.status === "review") && (
                    <div className="flex gap-2 shrink-0">
                      <Button size="sm" className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white text-xs" onClick={() => statusMut.mutate({ id: r.id, status: "approved", responseNote: r.targetDate ? `Troca aprovada para ${formatDateOnly(r.targetDate)}.` : "Troca de sobreaviso aprovada." })} disabled={statusMut.isPending}>
                        <CheckCircle2 className="h-3 w-3 mr-1" />Aprovado
                      </Button>
                      <Button size="sm" className="h-8 bg-red-500 hover:bg-red-600 text-white text-xs" onClick={() => statusMut.mutate({ id: r.id, status: "rejected", responseNote: "Troca de sobreaviso recusada pelo gestor." })} disabled={statusMut.isPending}>
                        <XCircle className="h-3 w-3 mr-1" />Recusado
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Create Schedule Dialog (Admin) */}
      <Dialog open={showCreate} onOpenChange={setShowCreate}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Nova escala de sobreaviso</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {isAdmin && (
              <div className="space-y-2">
                <Label>Técnico</Label>
                <Select value={form.technicianId} onValueChange={v => setForm(f => ({ ...f, technicianId: v }))}>
                  <SelectTrigger><SelectValue placeholder="Selecione o técnico" /></SelectTrigger>
                  <SelectContent>
                    {technicians.map((t: any) => <SelectItem key={t.id} value={String(t.id)}>{t.name || `Técnico #${t.id}`}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-2">
              <Label>Data</Label>
              <Input type="date" value={form.day} onChange={e => setForm(f => ({ ...f, day: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label>Turno</Label>
              <Input value={form.shift} onChange={e => setForm(f => ({ ...f, shift: e.target.value }))} placeholder="Sobreaviso" />
            </div>
            <div className="space-y-2">
              <Label>Observação (opcional)</Label>
              <Textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} placeholder="Informações adicionais..." />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowCreate(false)}>Cancelar</Button>
            <Button className="bg-[#1456d9] hover:bg-[#0f3fa8] text-white" disabled={!form.technicianId || !form.day} onClick={() => createMut.mutate({ technicianId: Number(form.technicianId), day: form.day, shift: form.shift || "Sobreaviso", notes: form.notes || undefined })}>
              Cadastrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Note Dialog */}
      <Dialog open={noteDialog !== null} onOpenChange={() => setNoteDialog(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Adicionar observação</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <Textarea value={noteText} onChange={e => setNoteText(e.target.value)} placeholder="Escreva sua observação..." rows={3} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setNoteDialog(null)}>Cancelar</Button>
            <Button className="bg-[#1456d9] hover:bg-[#0f3fa8] text-white" disabled={!noteText.trim()} onClick={() => addNoteMut.mutate({ id: noteDialog!, note: noteText })}>
              Salvar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Swap Request Dialog (Technician) */}
      <Dialog open={swapDialog !== null} onOpenChange={() => setSwapDialog(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Solicitar alteração de sobreaviso</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label>O que você precisa solicitar?</Label>
              <Select value={swapForm.mode} onValueChange={(value: "cancel" | "swap") => setSwapForm(f => ({ ...f, mode: value, targetDate: "", swapWithTechnicianId: "" }))}>
                <SelectTrigger><SelectValue placeholder="Selecione a modalidade" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="cancel">Cancelar o sobreaviso deste dia</SelectItem>
                  <SelectItem value="swap">Inverter com outro técnico</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              {swapForm.mode === "cancel" ? "O gestor analisará o cancelamento da sua escala neste dia." : "Escolha o técnico e a data da escala dele para solicitar a inversão."}
            </div>
            <div className="space-y-2">
              <Label>Motivo da solicitação</Label>
              <Textarea value={swapForm.reason} onChange={e => setSwapForm(f => ({ ...f, reason: e.target.value }))} placeholder="Explique o motivo..." rows={3} />
            </div>
            {swapForm.mode === "swap" && (
              <>
                <div className="space-y-2">
                  <Label>Data do sobreaviso do outro técnico</Label>
                  <Input type="date" value={swapForm.targetDate} onChange={e => setSwapForm(f => ({ ...f, targetDate: e.target.value }))} />
                </div>
                <div className="space-y-2">
                  <Label>Inverter com qual técnico?</Label>
                  <Select value={swapForm.swapWithTechnicianId} onValueChange={v => setSwapForm(f => ({ ...f, swapWithTechnicianId: v }))}>
                    <SelectTrigger><SelectValue placeholder="Selecione o colega" /></SelectTrigger>
                    <SelectContent>
                      {allUsers.filter((u: any) => u.id !== user?.id && u.role === "user").map((t: any) => <SelectItem key={t.id} value={String(t.id)}>{t.name || `Técnico #${t.id}`}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSwapDialog(null)}>Cancelar</Button>
            <Button
              className="bg-amber-500 hover:bg-amber-600 text-white"
              disabled={!swapForm.reason.trim() || (swapForm.mode === "swap" && (!swapForm.targetDate || !swapForm.swapWithTechnicianId)) || swapMut.isPending}
              onClick={() => swapMut.mutate({
                onCallId: swapDialog!,
                mode: swapForm.mode,
                reason: swapForm.reason,
                targetDate: swapForm.mode === "swap" ? swapForm.targetDate : undefined,
                swapWithTechnicianId: swapForm.mode === "swap" ? Number(swapForm.swapWithTechnicianId) : undefined,
              })}
            >
              {swapMut.isPending ? "Enviando..." : "Enviar solicitação"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Pending Swap Request Dialog (Technician) */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Editar solicitação de sobreaviso</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-800">
              Você pode editar esta solicitação enquanto ela estiver pendente. Depois da decisão do gestor, o histórico fica bloqueado.
            </div>
            <div className="space-y-2">
              <Label>O que você precisa solicitar?</Label>
              <Select value={swapForm.mode} onValueChange={(value: "cancel" | "swap") => setSwapForm(f => ({ ...f, mode: value, targetDate: "", swapWithTechnicianId: "" }))}>
                <SelectTrigger><SelectValue placeholder="Selecione a modalidade" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="cancel">Cancelar o sobreaviso deste dia</SelectItem>
                  <SelectItem value="swap">Inverter com outro técnico</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Motivo da solicitação</Label>
              <Textarea value={swapForm.reason} onChange={e => setSwapForm(f => ({ ...f, reason: e.target.value }))} placeholder="Explique o motivo..." rows={3} />
            </div>
            {swapForm.mode === "swap" && (
              <>
                <div className="space-y-2">
                  <Label>Data do sobreaviso do outro técnico</Label>
                  <Input type="date" value={swapForm.targetDate} onChange={e => setSwapForm(f => ({ ...f, targetDate: e.target.value }))} />
                </div>
                <div className="space-y-2">
                  <Label>Inverter com qual técnico?</Label>
                  <Select value={swapForm.swapWithTechnicianId} onValueChange={v => setSwapForm(f => ({ ...f, swapWithTechnicianId: v }))}>
                    <SelectTrigger><SelectValue placeholder="Selecione o colega" /></SelectTrigger>
                    <SelectContent>
                      {allUsers.filter((u: any) => u.id !== user?.id && u.role === "user").map((t: any) => <SelectItem key={t.id} value={String(t.id)}>{t.name || `Técnico #${t.id}`}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialogOpen(false)}>Cancelar</Button>
            <Button
              className="bg-[#1456d9] hover:bg-[#0f3fa8] text-white"
              disabled={!editRequest || !swapForm.reason.trim() || (swapForm.mode === "swap" && (!swapForm.targetDate || !swapForm.swapWithTechnicianId)) || editSwapMut.isPending}
              onClick={() => editSwapMut.mutate({
                requestId: editRequest!.id,
                mode: swapForm.mode,
                reason: swapForm.reason.trim(),
                targetDate: swapForm.mode === "swap" ? swapForm.targetDate : undefined,
                swapWithTechnicianId: swapForm.mode === "swap" ? Number(swapForm.swapWithTechnicianId) : undefined,
              })}
            >
              {editSwapMut.isPending ? "Salvando..." : "Salvar alterações"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      </div>
    </div>
  );
}
