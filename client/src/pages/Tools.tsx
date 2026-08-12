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
import { MobileAppNav } from "@/components/MobileAppNav";
import { TopNav } from "@/components/TopNav";
import { ChevronLeft, Eye, EyeOff, MessageSquarePlus, Pencil, Plus, Trash2, Wrench, History } from "lucide-react";
import { ItemLogsModal } from "@/components/ItemLogsModal";
import { useState } from "react";
import { toast } from "sonner";

export default function Tools() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const utils = trpc.useUtils();
  const [page, setPage] = useState(1);
  const [searchId, setSearchId] = useState("");
  const [searchText, setSearchText] = useState("");
  const { data: toolsData, isLoading } = trpc.tools.list.useQuery({ page, pageSize: 10, search: searchText || undefined, searchId: searchId || undefined });
  const toolsList = toolsData?.items ?? [];
  const totalPages = Math.ceil((toolsData?.total ?? 0) / 10) || 1;
  const filteredTools = toolsList;
  const { data: usersList = [] } = trpc.users.list.useQuery(undefined, { enabled: isAdmin });

  const createMut = trpc.tools.create.useMutation({ onSuccess: () => { utils.tools.list.invalidate(); setShowCreate(false); toast.success("Ferramenta cadastrada"); } });
  const updateMut = trpc.tools.update.useMutation({ onSuccess: () => { utils.tools.list.invalidate(); setEditId(null); toast.success("Ferramenta atualizada"); } });
  const deleteMut = trpc.tools.delete.useMutation({ onSuccess: () => { utils.tools.list.invalidate(); toast.success("Ferramenta removida"); } });
  const addObsMut = trpc.tools.addObservation.useMutation({ onSuccess: () => { utils.tools.list.invalidate(); setObsId(null); toast.success("Observação adicionada"); } });

  const [showCreate, setShowCreate] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [obsId, setObsId] = useState<number | null>(null);
  const [form, setForm] = useState({ technicianId: 0, name: "", serialNumber: "", condition: "Em uso", publicNote: "", privateNote: "" });
  const [obsText, setObsText] = useState("");
  const [historyTarget, setHistoryTarget] = useState<{ id: number; name: string } | null>(null);

  const openEdit = (t: any) => { setForm({ technicianId: t.technicianId, name: t.name, serialNumber: t.serialNumber ?? "", condition: t.condition, publicNote: t.publicNote ?? "", privateNote: t.privateNote ?? "" }); setEditId(t.id); };
  const resetForm = () => setForm({ technicianId: 0, name: "", serialNumber: "", condition: "Em uso", publicNote: "", privateNote: "" });

  return (
    <div className="min-h-screen bg-[#f5f7fb]">
      <TopNav />
      <div className="p-6 md:p-10 max-w-[1400px] mx-auto">
        <MobileAppNav />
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

        {/* Barra de pesquisa por ID e nome */}
        <div className="bg-white p-4 rounded-2xl border border-[#e7ebf2] shadow-sm mb-6 flex flex-wrap gap-4 items-center">
          <div className="w-40">
            <Label className="text-xs text-[#8390a7] mb-1 block">Pesquisar por ID</Label>
            <Input placeholder="Ex: 5" value={searchId} onChange={e => setSearchId(e.target.value)} className="h-9 text-xs rounded-xl" />
          </div>
          <div className="flex-1 min-w-[200px]">
            <Label className="text-xs text-[#8390a7] mb-1 block">Pesquisar por nome ou série</Label>
            <Input placeholder="Ex: Furadeira..." value={searchText} onChange={e => setSearchText(e.target.value)} className="h-9 text-xs rounded-xl" />
          </div>
          {(searchId || searchText) && (
            <Button variant="ghost" size="sm" onClick={() => { setSearchId(""); setSearchText(""); }} className="text-xs text-[#1456d9] mt-5">
              Limpar busca
            </Button>
          )}
        </div>

        {isLoading ? (
          <div className="grid place-items-center py-20"><div className="h-8 w-8 rounded-full border-4 border-[#dfe6f2] border-t-[#1456d9] animate-spin" /></div>
        ) : filteredTools.length === 0 ? (
          <Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl">
            <CardContent className="py-16 text-center">
              <Wrench className="h-12 w-12 mx-auto text-[#c8d1e0] mb-4" />
              <p className="font-semibold text-lg">Nenhuma ferramenta cadastrada</p>
              <p className="text-sm text-[#8390a7] mt-2">{isAdmin ? "Cadastre a primeira ferramenta para começar." : "Seu gestor ainda não vinculou ferramentas ao seu perfil."}</p>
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
                          <span className="text-[10px] font-bold bg-[#e8efff] text-[#1456d9] px-1.5 py-0.5 rounded">ID #{t.id}</span>
                          <span>{t.name}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-[#60708d]">{t.serialNumber || "—"}</TableCell>
                      <TableCell>
                        <Badge variant="secondary" className={`rounded-full text-[11px] font-semibold ${t.technicianId && t.technicianId > 0 ? "bg-amber-100 text-amber-800" : "bg-emerald-100 text-emerald-800"}`}>
                          {t.technicianId && t.technicianId > 0 ? "Em uso" : "Disponível — em estoque"}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-[150px] truncate text-sm text-[#60708d]">{t.publicNote || "—"}</TableCell>
                      {isAdmin && <TableCell className="max-w-[150px] truncate text-sm text-[#c64b68] italic">{t.privateNote || "—"}</TableCell>}
                      <TableCell>
                        {isAdmin && (
                          <select
                            value={t.technicianId || ""}
                            onChange={(e) => updateMut.mutate({ id: t.id, technicianId: Number(e.target.value) || 0 })}
                            className="h-8 px-2 text-xs rounded-lg border border-[#e7ebf2] bg-white text-[#17243c]"
                          >
                            <option value="0">Sem técnico (Retirar)</option>
                            {usersList.filter((u: any) => u.role === "user").map((u: any) => (
                              <option key={u.id} value={u.id}>{u.name || u.email}</option>
                            ))}
                          </select>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => setHistoryTarget({ id: t.id, name: t.name })} className="h-8 w-8 rounded-lg hover:bg-[#f3e8ff] grid place-items-center transition" title="Histórico de movimentações"><History className="h-4 w-4 text-[#7c3aed]" /></button>
                          <button onClick={() => { setObsId(t.id); setObsText(""); }} className="h-8 w-8 rounded-lg hover:bg-[#e8efff] grid place-items-center transition" title="Observação"><MessageSquarePlus className="h-4 w-4 text-[#1456d9]" /></button>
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
        )}
        {totalPages > 1 && (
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
                    <SelectContent>{usersList.filter((u: any) => u.role === "user").map((u: any) => <SelectItem key={u.id} value={String(u.id)}>{u.name || u.email}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              )}
              <div><Label>Nome da ferramenta</Label><Input className="mt-1" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} placeholder="Ex: Furadeira de impacto" /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Nº Série</Label><Input className="mt-1" value={form.serialNumber} onChange={e => setForm(f => ({ ...f, serialNumber: e.target.value }))} placeholder="Opcional" /></div>
                <div><Label>Condição</Label>
                  <Select value={form.condition} onValueChange={v => setForm(f => ({ ...f, condition: v }))}>
                    <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Em uso">Em uso</SelectItem>
                      <SelectItem value="Em revisão">Em revisão</SelectItem>
                      <SelectItem value="Disponível">Disponível</SelectItem>
                      <SelectItem value="Descartada">Descartada</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div><Label>Observação pública</Label><Textarea className="mt-1" value={form.publicNote} onChange={e => setForm(f => ({ ...f, publicNote: e.target.value }))} placeholder="Visível ao técnico" rows={2} /></div>
              <div><Label className="flex items-center gap-1"><EyeOff className="h-3.5 w-3.5 text-[#c64b68]" /> Observação privada (somente gestor)</Label><Textarea className="mt-1" value={form.privateNote} onChange={e => setForm(f => ({ ...f, privateNote: e.target.value }))} placeholder="Invisível ao técnico" rows={2} /></div>
              <Button onClick={() => createMut.mutate(form)} disabled={!form.name || !form.technicianId || createMut.isPending} className="w-full rounded-xl bg-[#1456d9] hover:bg-[#0f45b0] text-white font-semibold">
                {createMut.isPending ? "Salvando..." : "Cadastrar ferramenta"}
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
                    {usersList.filter((u: any) => u.role === "user").map((u: any) => (
                      <option key={u.id} value={u.id}>{u.name}</option>
                    ))}
                  </select>
                </div>
              )}
              <div><Label>Nome</Label><Input className="mt-1" value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} /></div>
              <div className="grid grid-cols-2 gap-3">
                <div><Label>Nº Série</Label><Input className="mt-1" value={form.serialNumber} onChange={e => setForm(f => ({ ...f, serialNumber: e.target.value }))} /></div>
                <div><Label>Condição</Label>
                  <Select value={form.condition} onValueChange={v => setForm(f => ({ ...f, condition: v }))}>
                    <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Em uso">Em uso</SelectItem>
                      <SelectItem value="Em revisão">Em revisão</SelectItem>
                      <SelectItem value="Disponível">Disponível</SelectItem>
                      <SelectItem value="Descartada">Descartada</SelectItem>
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
              <Textarea value={obsText} onChange={e => setObsText(e.target.value)} placeholder="Escreva sua observação sobre esta ferramenta..." rows={4} />
              <Button onClick={() => obsId && addObsMut.mutate({ id: obsId, note: obsText })} disabled={!obsText.trim() || addObsMut.isPending} className="w-full rounded-xl bg-[#1456d9] hover:bg-[#0f45b0] text-white font-semibold">
                {addObsMut.isPending ? "Enviando..." : "Enviar observação"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
