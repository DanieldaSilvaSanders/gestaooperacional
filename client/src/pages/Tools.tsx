import { useAuth } from "@/_core/hooks/useAuth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { TopNav } from "@/components/TopNav";
import { ChevronLeft, Eye, EyeOff, MessageSquarePlus, Pencil, Plus, Trash2, Wrench, History } from "lucide-react";
import { ItemLogsModal } from "@/components/ItemLogsModal";
import { StockRequestEvidence } from "@/components/StockRequestEvidence";
import { useState } from "react";
import { isTechnicianRole } from "@shared/userRoles";
import { ObservationFields, ObservationMessageBox, ObservationSummary } from "@/components/ObservationFields";
import { toast } from "sonner";
import { getTechnicianMessage } from "@/lib/observationUtils";

export default function Tools() {
  const { user } = useAuth();
  const remoteManagerId = typeof window !== "undefined" ? sessionStorage.getItem("remote_manager_id") : null;
  const remoteManagerName = typeof window !== "undefined" ? sessionStorage.getItem("remote_manager_name") : null;
  const numericRemoteId = remoteManagerId ? Number(remoteManagerId) : undefined;
  const isRemote = !!numericRemoteId;

  const isAdmin = user?.role === "admin" || isRemote;
  const utils = trpc.useUtils();
  const [page, setPage] = useState(1);
  const [searchId, setSearchId] = useState("");
  const [searchText, setSearchText] = useState("");
  const [stockFilter, setStockFilter] = useState<"Todos" | "Disponível" | "Em uso" | "Manutenção" | "Descarte">("Todos");
  const pageSize = isAdmin ? 100 : 10;
  const { data: settingsData } = trpc.settings.get.useQuery();
  const maxPhotosLimit = settingsData?.maxPhotosPerRequest ?? 3;

  const { data: toolsData, isLoading } = trpc.tools.list.useQuery({ page, pageSize, search: searchText || undefined, searchId: searchId || undefined, ...(numericRemoteId ? { managerId: numericRemoteId } : {}) });
  const toolsList = toolsData?.items ?? [];
  const totalPages = Math.ceil((toolsData?.total ?? 0) / pageSize) || 1;
  const getStockState = (tool: any) => tool.technicianId && tool.technicianId > 0 ? "Em uso" : (tool.condition === "Manutenção" || tool.condition === "Descarte" ? tool.condition : "Disponível");
  const availableTools = toolsList.filter((tool: any) => getStockState(tool) !== "Manutenção" && getStockState(tool) !== "Descarte");
  const maintenanceTools = toolsList.filter((tool: any) => getStockState(tool) === "Manutenção");
  const discardedTools = toolsList.filter((tool: any) => getStockState(tool) === "Descarte");
  const matchesStockFilter = (tool: any) => stockFilter === "Todos" || getStockState(tool) === stockFilter;
  const filteredTools = availableTools.filter(matchesStockFilter);
  const visibleMaintenanceTools = (stockFilter === "Todos" || stockFilter === "Manutenção") ? maintenanceTools : [];
  const visibleDiscardedTools = (stockFilter === "Todos" || stockFilter === "Descarte") ? discardedTools : [];
  const showMainToolTable = stockFilter !== "Manutenção" && stockFilter !== "Descarte";
  const stockFilterOptions: Array<"Todos" | "Disponível" | "Em uso" | "Manutenção" | "Descarte"> = ["Todos", "Disponível", "Em uso", "Manutenção", "Descarte"];
  const stockFilterCounts = stockFilterOptions.reduce<Record<string, number>>((counts, filter) => {
    counts[filter] = toolsList.filter((tool: any) => filter === "Todos" || getStockState(tool) === filter).length;
    return counts;
  }, {});
  const { data: usersList = [] } = trpc.users.list.useQuery(numericRemoteId ? { managerId: numericRemoteId } : undefined, { enabled: isAdmin });

  const createMut = trpc.tools.create.useMutation({ onSuccess: () => { utils.tools.list.invalidate(); setShowCreate(false); toast.success("Ferramenta cadastrada"); } });
  const updateMut = trpc.tools.update.useMutation({ onSuccess: () => { utils.tools.list.invalidate(); setEditId(null); toast.success("Ferramenta atualizada"); } });
  const deleteMut = trpc.tools.delete.useMutation({ onSuccess: () => { utils.tools.list.invalidate(); toast.success("Ferramenta removida"); } });
  const addObsMut = trpc.tools.addObservation.useMutation({ onSuccess: () => { utils.tools.list.invalidate(); setObsId(null); toast.success("Observação adicionada"); } });
  const setStockStateMut = trpc.tools.setStockState.useMutation({ onSuccess: () => { utils.tools.list.invalidate(); toast.success("Estado do estoque atualizado"); }, onError: (err) => toast.error(err.message) });
  const returnToolMut = trpc.tools.returnToTechnician.useMutation({ onSuccess: () => { utils.tools.list.invalidate(); toast.success("Ferramenta devolvida ao técnico"); }, onError: (err) => toast.error(err.message) });
  const requestSwapMut = trpc.tools.requestSwap.useMutation({ onSuccess: () => { toast.success("Solicitação enviada ao gestor"); setRequestTool(null); setRequestReason(""); setRequestPhotoUrls([]); }, onError: (err) => toast.error(err.message) });
  const uploadPhotoMutation = trpc.photos.upload.useMutation({ onError: (err) => toast.error(err.message) });

  const [showCreate, setShowCreate] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [obsId, setObsId] = useState<number | null>(null);
  const [form, setForm] = useState({ technicianId: 0, name: "", serialNumber: "", condition: "Disponível", publicNote: "", privateNote: "" });
  const [obsText, setObsText] = useState("");
  const [obsTechnicianText, setObsTechnicianText] = useState("");
  const [obsPrivateText, setObsPrivateText] = useState("");
  const [historyTarget, setHistoryTarget] = useState<{ id: number; name: string } | null>(null);
  const [requestTool, setRequestTool] = useState<any>(null);
  const [requestReason, setRequestReason] = useState("");
  const [requestPhotoUrls, setRequestPhotoUrls] = useState<string[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [selectedToolTechnicians, setSelectedToolTechnicians] = useState<Record<number, string>>({});

  const activeTechnicians = usersList.filter((u: any) => isTechnicianRole(u.role) && u.active !== false);
  const renderReturnToTechnician = (tool: any) => {
    const selectedTechnicianId = selectedToolTechnicians[tool.id] ?? "";
    return isAdmin ? (
      <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
        <select
          value={selectedTechnicianId}
          onChange={(event) => setSelectedToolTechnicians((current) => ({ ...current, [tool.id]: event.target.value }))}
          className="h-8 min-w-[180px] rounded-lg border border-[#dfe6f2] bg-white px-2 text-xs text-[#17243c]"
          aria-label={`Selecionar técnico para devolver ${tool.name}`}
        >
          <option value="">Selecionar técnico</option>
          {activeTechnicians.map((technician: any) => <option key={technician.id} value={String(technician.id)}>{technician.name || technician.email || `Técnico #${technician.id}`}</option>)}
        </select>
        <Button
          size="sm"
          disabled={!selectedTechnicianId || returnToolMut.isPending}
          className="h-8 bg-[#1456d9] hover:bg-[#0f45b0] text-white text-xs"
          onClick={() => returnToolMut.mutate({ id: tool.id, technicianId: Number(selectedTechnicianId), note: `Devolução pelo gestor a partir de ${getStockState(tool).toLowerCase()}.` })}
        >
          {returnToolMut.isPending ? "Devolvendo..." : "Devolver ao técnico"}
        </Button>
      </div>
    ) : null;
  };

  const openEdit = (t: any) => { setForm({ technicianId: t.technicianId, name: t.name, serialNumber: t.serialNumber ?? "", condition: t.condition, publicNote: t.publicNote ?? "", privateNote: t.privateNote ?? "" }); setEditId(t.id); };
  const resetForm = () => setForm({ technicianId: 0, name: "", serialNumber: "", condition: "Disponível", publicNote: "", privateNote: "" });

  return (
    <div className="min-h-screen bg-[#f5f7fb]">
      <TopNav />
      <div className="p-6 md:p-10 max-w-[1400px] mx-auto">
        <div className="flex items-center gap-3 mb-2">
          <div className="h-10 w-10 rounded-xl bg-[#1456d9]/10 text-[#1456d9] grid place-items-center"><Wrench className="h-5 w-5" /></div>
          <div>
            <p className="text-[10px] font-bold tracking-[.2em] text-[#1456d9] uppercase">Inventário</p>
            <h1 className="text-2xl font-bold tracking-tight">Controle de Estoque</h1>
          </div>
          {isAdmin && (
            <Button onClick={() => { resetForm(); setShowCreate(true); }} className="ml-auto rounded-xl bg-[#d9f36a] hover:bg-[#c6e354] text-[#10213f] gap-2 font-semibold">
              <Plus className="h-4 w-4" /> Nova ferramenta
            </Button>
          )}
        </div>
        <p className="text-sm text-[#8390a7] mb-8 ml-[52px]">
          {isAdmin ? "Gerencie todas as ferramentas da equipe. Observações privadas são exclusivas do gestor." : "Suas ferramentas vinculadas. Adicione observações quando necessário."}
        </p>

        {/* Barra de pesquisa por ID, nome, série e condição */}
        <div className="bg-white p-4 rounded-2xl border border-[#e7ebf2] shadow-sm mb-6 space-y-3">
          <div className="flex flex-wrap gap-4 items-end">
            <div className="w-full sm:w-40">
              <Label className="text-xs text-[#8390a7] mb-1 block">Pesquisar por ID</Label>
              <Input placeholder="Ex: 0" inputMode="numeric" value={searchId} onChange={e => { setSearchId(e.target.value); setPage(1); }} className="h-9 text-xs rounded-xl" />
            </div>
            <div className="flex-1 min-w-[200px]">
              <Label className="text-xs text-[#8390a7] mb-1 block">Pesquisar por nome ou série</Label>
              <Input placeholder="Ex: Furadeira..." value={searchText} onChange={e => { setSearchText(e.target.value); setPage(1); }} className="h-9 text-xs rounded-xl" />
            </div>
            {(searchId || searchText || stockFilter !== "Todos") && (
              <Button variant="ghost" size="sm" onClick={() => { setSearchId(""); setSearchText(""); setStockFilter("Todos"); setPage(1); }} className="text-xs text-[#1456d9]">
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

        {isAdmin && (visibleMaintenanceTools.length > 0 || visibleDiscardedTools.length > 0) && (
          <div className="space-y-4 mb-6">
            {visibleMaintenanceTools.length > 0 && (
              <Card className="border-0 border-l-4 border-amber-400 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl overflow-hidden">
                <CardHeader className="bg-amber-50/70 pb-3"><CardTitle className="text-base text-amber-900">Manutenção <span className="text-sm font-normal text-amber-700">({maintenanceTools.length})</span></CardTitle><p className="text-xs text-amber-800/80">Itens fora do estoque disponível aguardando reparo.</p></CardHeader>
                <CardContent className="p-4 space-y-3">
                  {visibleMaintenanceTools.map((tool: any) => (
                    <div key={tool.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-200 bg-white p-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-sm text-[#10213f]">{tool.name} <span className="text-[10px] text-[#8390a7]">ID #{tool.displayId ?? 0}</span></p>
                        <p className="text-xs text-[#60708d]">{tool.lastTechnicianName ? `Técnico anterior: ${tool.lastTechnicianName}` : "Sem técnico vinculado"}</p>
                        <StockRequestEvidence request={tool.stockRequest} />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {renderReturnToTechnician(tool)}
                        <Button size="sm" className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white text-xs" onClick={() => setStockStateMut.mutate({ id: tool.id, state: "Disponível" })}>Retornar ao disponível</Button>
                        <Button size="sm" variant="outline" className="h-8 border-red-200 text-red-700 hover:bg-red-50 text-xs" onClick={() => setStockStateMut.mutate({ id: tool.id, state: "Descarte" })}>Mover para descarte</Button>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
            {visibleDiscardedTools.length > 0 && (
              <Card className="border-0 border-l-4 border-red-500 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl overflow-hidden">
                <CardHeader className="bg-red-50/70 pb-3"><CardTitle className="text-base text-red-900">Descarte <span className="text-sm font-normal text-red-700">({discardedTools.length})</span></CardTitle><p className="text-xs text-red-800/80">Itens retirados da disponibilidade e separados para descarte.</p></CardHeader>
                <CardContent className="p-4 space-y-3">
                  {visibleDiscardedTools.map((tool: any) => (
                    <div key={tool.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-red-200 bg-white p-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-sm text-[#10213f]">{tool.name} <span className="text-[10px] text-[#8390a7]">ID #{tool.displayId ?? 0}</span></p>
                        <p className="text-xs text-[#60708d]">Sem técnico vinculado</p>
                        <StockRequestEvidence request={tool.stockRequest} />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {renderReturnToTechnician(tool)}
                        <Button size="sm" className="h-8 bg-emerald-600 hover:bg-emerald-700 text-white text-xs" onClick={() => setStockStateMut.mutate({ id: tool.id, state: "Disponível" })}>Retornar ao disponível</Button>
                        <Button size="sm" variant="outline" className="h-8 border-amber-200 text-amber-700 hover:bg-amber-50 text-xs" onClick={() => setStockStateMut.mutate({ id: tool.id, state: "Manutenção" })}>Mover para manutenção</Button>
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {showMainToolTable && (isLoading ? (
          <div className="grid place-items-center py-20"><div className="h-8 w-8 rounded-full border-4 border-[#dfe6f2] border-t-[#1456d9] animate-spin" /></div>
        ) : filteredTools.length === 0 ? (
          <Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl">
            <CardContent className="py-16 text-center">
              <Wrench className="h-12 w-12 mx-auto text-[#c8d1e0] mb-4" />
              <p className="font-semibold text-lg">{searchId || searchText || stockFilter !== "Todos" ? "Nenhuma ferramenta encontrada" : "Nenhuma ferramenta cadastrada"}</p>
              <p className="text-sm text-[#8390a7] mt-2">{searchId || searchText || stockFilter !== "Todos" ? "Tente outro nome, número de série, ID ou condição." : (isAdmin ? "Cadastre a primeira ferramenta para começar." : "Seu gestor ainda não vinculou ferramentas ao seu perfil.")}</p>
            </CardContent>
          </Card>
        ) : (
          <Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl overflow-hidden">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-[#f8fafd]">
                    <TableHead className="font-semibold text-[#4a5568]">Ferramenta</TableHead>
                    <TableHead className="font-semibold text-[#4a5568]">Nº Série</TableHead>
                    <TableHead className="font-semibold text-[#4a5568]">Condição</TableHead>
                    <TableHead className="font-semibold text-[#4a5568]">Observação pública</TableHead>
                    {isAdmin && <TableHead className="font-semibold text-[#4a5568]"><span className="flex items-center gap-1"><EyeOff className="h-3.5 w-3.5" /> Privada</span></TableHead>}
                    {isAdmin && <TableHead className="font-semibold text-[#4a5568]">Técnico responsável</TableHead>}
                    <TableHead className="text-right font-semibold text-[#4a5568]">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredTools.map((t: any) => {
                    const assignedTech = usersList.find((u: any) => u.id === t.technicianId);
                    return (
                    <TableRow key={t.id} className="hover:bg-[#f8fafd] transition">
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-bold bg-[#e8efff] text-[#1456d9] px-1.5 py-0.5 rounded">ID #{t.displayId ?? 0}</span>
                          <span>{t.name}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-[#60708d]">{t.serialNumber || "—"}</TableCell>
                      <TableCell>
                                                  <Badge variant="secondary" className={`rounded-full text-[11px] font-semibold ${getStockState(t) === "Em uso" ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
                            {getStockState(t) === "Em uso" ? "Em uso" : "Disponível — em estoque"}
                          </Badge>

                      </TableCell>
                      <TableCell className="max-w-[240px] text-sm text-[#60708d]"><ObservationSummary publicNote={t.publicNote} technicianNote={t.technicianNote} canViewPrivate={false} /></TableCell>
                      {isAdmin && <TableCell className="max-w-[190px] text-sm text-[#c64b68] italic"><ObservationSummary privateNote={t.privateNote} canViewPrivate /></TableCell>}
                      <TableCell>
                        {isAdmin && (
                          <select
                            value={t.technicianId || ""}
                            onChange={(e) => updateMut.mutate({ id: t.id, technicianId: Number(e.target.value) || 0 })}
                            className="h-8 px-2 text-xs rounded-lg border border-[#e7ebf2] bg-white text-[#17243c]"
                          >
                            <option value="0">Sem técnico (Retirar)</option>
                            {usersList.filter((u: any) => isTechnicianRole(u.role)).map((u: any) => (
                              <option key={u.id} value={u.id}>{u.name || u.email}</option>
                            ))}
                          </select>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          {!isAdmin && t.technicianId > 0 && <Button size="sm" variant="outline" className="h-8 rounded-lg px-2 text-[10px] text-[#d38b13] border-[#d38b13]/40 hover:bg-[#fff7e6]" onClick={() => { setRequestTool(t); setRequestReason(""); }}>Solicitar troca</Button>}
                          {isAdmin && <>
                            <Button size="sm" variant="outline" className="h-8 rounded-lg px-2 text-[10px] text-amber-700 border-amber-200 hover:bg-amber-50" onClick={() => setStockStateMut.mutate({ id: t.id, state: "Manutenção" })}>Manutenção</Button>
                            <Button size="sm" variant="outline" className="h-8 rounded-lg px-2 text-[10px] text-red-700 border-red-200 hover:bg-red-50" onClick={() => setStockStateMut.mutate({ id: t.id, state: "Descarte" })}>Descarte</Button>
                          </>}
                          <button onClick={() => setHistoryTarget({ id: t.id, name: t.name })} className="h-8 w-8 rounded-lg hover:bg-[#f3e8ff] grid place-items-center transition" title="Histórico de movimentações"><History className="h-4 w-4 text-[#7c3aed]" /></button>
                          <button onClick={() => { setObsId(t.id); setObsText(t.publicNote || ""); setObsTechnicianText(getTechnicianMessage(t.technicianNote)); setObsPrivateText(t.privateNote || ""); }} className="h-8 w-8 rounded-lg hover:bg-[#e8efff] grid place-items-center transition" title="Observações do gestor e do técnico"><MessageSquarePlus className="h-4 w-4 text-[#1456d9]" /></button>
                          {isAdmin && <button onClick={() => openEdit(t)} className="h-8 w-8 rounded-lg hover:bg-[#fff3dc] grid place-items-center transition" title="Editar"><Pencil className="h-4 w-4 text-[#d38b13]" /></button>}
                          {isAdmin && <button onClick={() => { if (confirm("Remover esta ferramenta?")) deleteMut.mutate({ id: t.id }); }} className="h-8 w-8 rounded-lg hover:bg-[#fde8ee] grid place-items-center transition" title="Excluir"><Trash2 className="h-4 w-4 text-[#c64b68]" /></button>}
                        </div>
                      </TableCell>
                    </TableRow>
                  );})}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        ))}
        {stockFilter === "Todos" && totalPages > 1 && (
          <div className="flex items-center justify-between pt-4 mt-4 bg-white p-4 rounded-2xl border border-[#e7ebf2] shadow-sm">
            <p className="text-xs text-[#8390a7]">Página {page} de {totalPages} (Total: {toolsData?.total ?? 0} ferramentas)</p>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setPage(p => Math.max(p - 1, 1))} disabled={page === 1}>Anterior</Button>
              <Button variant="outline" size="sm" onClick={() => setPage(p => Math.min(p + 1, totalPages))} disabled={!toolsData?.hasNextPage && page >= totalPages}>Próxima</Button>
            </div>
          </div>
        )}

        {/* Dialog: Criar ferramenta */}
        <Dialog open={showCreate} onOpenChange={setShowCreate}>
          <DialogContent className="sm:max-w-lg rounded-2xl">
            <DialogHeader><DialogTitle>Cadastrar ferramenta</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-2">
              {isAdmin && usersList.length > 0 && (
                <div><Label>Técnico responsável</Label>
                  <Select value={String(form.technicianId || "")} onValueChange={v => setForm(f => ({ ...f, technicianId: Number(v) }))}>
                    <SelectTrigger className="mt-1"><SelectValue placeholder="Selecione" /></SelectTrigger>
                    <SelectContent>{usersList.filter((u: any) => isTechnicianRole(u.role)).map((u: any) => <SelectItem key={u.id} value={String(u.id)}>{u.name || u.email}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              )}
              <div><Label>Nome da ferramenta</Label><Input className="mt-1" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Ex: Furadeira de impacto" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Nº Série</Label><Input className="mt-1" value={form.serialNumber} onChange={e => setForm(f => ({ ...f, serialNumber: e.target.value }))} placeholder="Opcional" /></div>
                <div><Label>Estado</Label>
                  <Select value={form.condition} onValueChange={v => setForm(f => ({ ...f, condition: v }))}>
                    <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Disponível">Disponível</SelectItem>
                      <SelectItem value="Em uso">Em uso</SelectItem>
                      <SelectItem value="Manutenção">Manutenção</SelectItem>
                      <SelectItem value="Descarte">Descarte</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div><Label>Observação pública</Label><Textarea className="mt-1" value={form.publicNote} onChange={e => setForm(f => ({ ...f, publicNote: e.target.value }))} placeholder="Visível ao técnico" rows={2} /></div>
              <div><Label className="flex items-center gap-1"><EyeOff className="h-3.5 w-3.5 text-[#c64b68]" /> Observação privada (somente gestor)</Label><Textarea className="mt-1" value={form.privateNote} onChange={e => setForm(f => ({ ...f, privateNote: e.target.value }))} placeholder="Invisível ao técnico" rows={2} /></div>
              <Button onClick={() => createMut.mutate(form)} disabled={!form.name.trim() || createMut.isPending} className="w-full rounded-xl bg-[#1456d9] hover:bg-[#0f45b0] text-white font-semibold">
                {createMut.isPending ? "Salvando..." : "Cadastrar ferramenta"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        <Dialog open={requestTool !== null} onOpenChange={(open) => { if (!open) { setRequestTool(null); setRequestReason(""); setRequestPhotoUrls([]); } }}>
          <DialogContent className="sm:max-w-md rounded-2xl max-h-[90vh] overflow-y-auto">
            <DialogHeader><DialogTitle>Solicitar troca / descarte</DialogTitle></DialogHeader>
            <p className="text-sm text-[#60708d]">Ferramenta #{requestTool?.id} — {requestTool?.name}</p>
            <div className="space-y-4 mt-2">
              <div>
                <Label>Motivo da solicitação</Label>
                <Textarea className="mt-1" value={requestReason} onChange={e => setRequestReason(e.target.value)} placeholder="Descreva o problema ou motivo da solicitação..." rows={3} />
              </div>
              <div>
                <Label className="flex items-center justify-between">
                  <span>Fotos do item (máximo {maxPhotosLimit}, pelo menos 1 obrigatória) <span className="text-red-500">*</span></span>
                  <span className="text-xs text-[#8390a7] font-medium">{requestPhotoUrls.length}/{maxPhotosLimit} fotos</span>
                </Label>
                <div className="mt-1">
                  <Input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={requestPhotoUrls.length >= maxPhotosLimit}
                    onChange={async (e) => {
                      const files = Array.from(e.target.files || []);
                      if (files.length === 0 || !requestTool) return;
                      const remainingSlots = maxPhotosLimit - requestPhotoUrls.length;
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
                          const res = await uploadPhotoMutation.mutateAsync({ entityType: "tool", entityId: requestTool.id, fileName: file.name, mimeType: file.type || "image/jpeg", base64: base64Data, caption: "Foto para solicitação de troca" });
                          if (res?.url) {
                            setRequestPhotoUrls(prev => [...prev, res.url].slice(0, maxPhotosLimit));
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
                {requestPhotoUrls.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {requestPhotoUrls.map((url, idx) => (
                      <div key={idx} className="relative w-20 h-20 rounded-lg overflow-hidden border border-[#dfe6f2] group">
                        <img src={url} alt={`Foto ${idx + 1}`} className="h-full w-full object-cover" loading="lazy" decoding="async" width={80} height={80} />
                        <button
                          type="button"
                          onClick={() => setRequestPhotoUrls(prev => prev.filter((_, i) => i !== idx))}
                          className="absolute top-1 right-1 bg-red-600 text-white rounded-full p-0.5 text-[10px] w-5 h-5 flex items-center justify-center opacity-80 hover:opacity-100"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              <Button disabled={!requestReason.trim() || requestPhotoUrls.length === 0 || requestSwapMut.isPending || isUploading} onClick={() => requestTool && requestSwapMut.mutate({ toolId: requestTool.id, reason: `${requestReason.trim()}${requestPhotoUrls.map(u => ` [Foto: ${u}]`).join("")}` })} className="w-full rounded-xl bg-[#d38b13] hover:bg-[#b87710] text-white font-semibold">
                {isUploading ? "Enviando fotos..." : requestSwapMut.isPending ? "Enviando..." : "Enviar solicitação"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {historyTarget && (
          <ItemLogsModal
            itemType="tool"
            itemId={historyTarget.id}
            itemName={historyTarget.name}
            isOpen={true}
            onClose={() => setHistoryTarget(null)}
          />
        )}

        {/* Dialog: Editar ferramenta */}
        <Dialog open={editId !== null} onOpenChange={() => setEditId(null)}>
          <DialogContent className="sm:max-w-lg rounded-2xl">
            <DialogHeader><DialogTitle>Editar ferramenta</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-2">
              {isAdmin && (
                <div>
                  <Label>Técnico responsável (Vincular / Desvincular)</Label>
                  <select
                    value={form.technicianId || ""}
                    onChange={e => setForm(f => ({ ...f, technicianId: Number(e.target.value) || 0 }))}
                    className="w-full h-10 px-3 mt-1 text-sm rounded-xl border border-[#e7ebf2] bg-white text-[#17243c]"
                  >
                    <option value="0">Sem técnico (Desvincular)</option>
                    {usersList.filter((u: any) => isTechnicianRole(u.role)).map((u: any) => (
                      <option key={u.id} value={u.id}>{u.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <div><Label>Nome</Label><Input className="mt-1" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Nº Série</Label><Input className="mt-1" value={form.serialNumber} onChange={e => setForm(f => ({ ...f, serialNumber: e.target.value }))} /></div>
                <div><Label>Estado</Label>
                  <Select value={form.condition} onValueChange={v => setForm(f => ({ ...f, condition: v }))}>
                    <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Disponível">Disponível</SelectItem>
                      <SelectItem value="Em uso">Em uso</SelectItem>
                      <SelectItem value="Manutenção">Manutenção</SelectItem>
                      <SelectItem value="Descarte">Descarte</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div><Label>Observação pública</Label><Textarea className="mt-1" value={form.publicNote} onChange={e => setForm(f => ({ ...f, publicNote: e.target.value }))} rows={2} /></div>
              <div><Label className="flex items-center gap-1"><EyeOff className="h-3.5 w-3.5 text-[#c64b68]" /> Privada (gestor)</Label><Textarea className="mt-1" value={form.privateNote} onChange={e => setForm(f => ({ ...f, privateNote: e.target.value }))} rows={2} /></div>
              <Button onClick={() => editId && updateMut.mutate({ id: editId, ...form })} disabled={updateMut.isPending} className="w-full rounded-xl bg-[#1456d9] hover:bg-[#0f45b0] text-white font-semibold">
                {updateMut.isPending ? "Salvando..." : "Salvar alterações"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>

        {/* Dialog: Adicionar observação */}
        <Dialog open={obsId !== null} onOpenChange={() => setObsId(null)}>
          <DialogContent className="sm:max-w-md rounded-2xl">
            <DialogHeader><DialogTitle>Adicionar observação</DialogTitle></DialogHeader>
            <div className="space-y-4 mt-2">
              {isAdmin ? (
                <div className="space-y-3">
                  <ObservationMessageBox label="Observação do gestor" value={obsText} onChange={setObsText} placeholder="Registre uma observação visível para a equipe..." helperText="Esta mensagem ficará visível para os utilizadores autorizados da equipe." tone="manager" showPrivate privateValue={obsPrivateText} onPrivateChange={setObsPrivateText} />
                  <ObservationMessageBox label="Observação do técnico" value={getTechnicianMessage(obsTechnicianText)} readOnly placeholder="Nenhuma observação do técnico registrada." helperText="A mensagem registrada pelo técnico aparece aqui somente para consulta." tone="technician" />
                </div>
              ) : (
                <div className="space-y-3">
                  <ObservationMessageBox label="Observação do gestor" value={obsText} readOnly placeholder="Nenhuma observação do gestor registrada." helperText="Esta mensagem foi deixada pelo gestor e é visível para a equipe." tone="manager" />
                  <ObservationMessageBox label="Observação do técnico" value={obsTechnicianText} onChange={setObsTechnicianText} placeholder="Registre uma observação sobre esta ferramenta..." helperText="Sua mensagem aparecerá abaixo da observação do gestor." tone="technician" />
                </div>
              )}
              <Button onClick={() => obsId && (isAdmin ? addObsMut.mutate({ id: obsId, note: obsText, publicNote: obsText, privateNote: obsPrivateText }) : addObsMut.mutate({ id: obsId, technicianNote: obsTechnicianText }))} disabled={(!obsText.trim() && !obsPrivateText.trim() && !obsTechnicianText.trim()) || addObsMut.isPending} className="w-full rounded-xl bg-[#1456d9] hover:bg-[#0f45b0] text-white font-semibold">
                {addObsMut.isPending ? "Enviando..." : "Enviar observação"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
