import { useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import { TopNav } from "@/components/TopNav";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { isTechnicianRole } from "@shared/userRoles";
import { ChevronLeft, UserRound, Wrench, CarFront, ShieldCheck, Link2, Unlink } from "lucide-react";

export default function TechnicianRelation() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const utils = trpc.useUtils();

  const { data: usersList = [] } = trpc.users.list.useQuery();
  const toolsQuery = trpc.tools.list.useQuery({ pageSize: 100 });
  const vehiclesQuery = trpc.vehicles.list.useQuery({ pageSize: 100 });
  const episQuery = trpc.epis.list.useQuery({ pageSize: 100 });
  const toolsList = toolsQuery.data?.items ?? [];
  const vehiclesList = vehiclesQuery.data?.items ?? [];
  const episList = episQuery.data?.items ?? [];

  const updateToolMut = trpc.tools.update.useMutation({
    onSuccess: () => {
      utils.tools.list.invalidate();
      utils.users.list.invalidate();
      toast.success("Vínculo da ferramenta atualizado");
    },
    onError: (err) => toast.error(err.message),
  });

  const updateVehicleMut = trpc.vehicles.update.useMutation({
    onSuccess: () => {
      utils.vehicles.list.invalidate();
      utils.users.list.invalidate();
      toast.success("Vínculo do veículo atualizado");
    },
    onError: (err) => toast.error(err.message),
  });

  const updateEpiMut = trpc.epis.update.useMutation({
    onSuccess: () => {
      utils.epis.list.invalidate();
      utils.users.list.invalidate();
      toast.success("Vínculo do EPI atualizado");
    },
    onError: (err) => toast.error(err.message),
  });

  const isManager = user?.role === "admin";
  const technicians = isManager ? usersList.filter((u: any) => isTechnicianRole(u.role)) : usersList.filter((u: any) => u.id === user?.id);
  const [selectedTechId, setSelectedTechId] = useState<number | null>(null);
  const [toolSearchTerm, setToolSearchTerm] = useState("");
  const [vehicleSearchTerm, setVehicleSearchTerm] = useState("");
  const [epiSearchTerm, setEpiSearchTerm] = useState("");

  const activeTech = technicians.find((t: any) => t.id === selectedTechId) || technicians[0] || usersList.find((u: any) => u.id === user?.id);
  const techId = activeTech?.id;

  const techTools = toolsList.filter((t: any) => t.technicianId === techId);
  const techVehicles = vehiclesList.filter((v: any) => v.technicianId === techId);
  const techEpis = episList.filter((e: any) => e.technicianId === techId);
  const availableTools = toolsList.filter((t: any) => !t.technicianId || t.technicianId === 0);
  const availableVehicles = vehiclesList.filter((v: any) => !v.technicianId || v.technicianId === 0);
  const availableEpis = episList.filter((e: any) => !e.technicianId || e.technicianId === 0);
  const filteredAvailableTools = availableTools.filter((tool: any) => `${tool.name} ${tool.serialNumber || ""}`.toLowerCase().includes(toolSearchTerm.toLowerCase()));
  const filteredAvailableVehicles = availableVehicles.filter((vehicle: any) => `${vehicle.model} ${vehicle.plate || ""}`.toLowerCase().includes(vehicleSearchTerm.toLowerCase()));
  const filteredAvailableEpis = availableEpis.filter((epi: any) => `${epi.name} ${epi.caNumber || ""}`.toLowerCase().includes(epiSearchTerm.toLowerCase()));

  const { data: requestsData } = trpc.requests.list.useQuery({ pageSize: 100 });
  const allRequests = requestsData?.items ?? [];

  return (
    <div className="min-h-screen bg-[#f5f7fb]">
      <TopNav />
      <div className="p-6 md:p-10 max-w-[1400px] mx-auto">
        <div className="flex items-center gap-3 mb-2">
          <a href="/" className="h-9 w-9 rounded-xl border border-[#e7ebf2] grid place-items-center hover:bg-white transition">
            <ChevronLeft className="h-4 w-4 text-[#60708d]" />
          </a>
          <div className="h-10 w-10 rounded-xl bg-[#1456d9]/10 text-[#1456d9] grid place-items-center">
            <UserRound className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[10px] font-bold tracking-[.2em] text-[#1456d9] uppercase">Gestão de Equipe</p>
            <h1 className="text-2xl font-bold tracking-tight">Relação por Técnico</h1>
          </div>
        </div>
        <p className="text-sm text-[#8390a7] mb-8 ml-[52px]">
          Visualize e gerencie ferramentas, veículos e EPIs vinculados a cada técnico. Itens alocados ficam indisponíveis para novos vínculos até serem desvinculados.
        </p>

        {technicians.length === 0 ? (
          <Card className="border-0 shadow-sm rounded-2xl p-12 text-center">
            <p className="text-sm text-[#8390a7]">Nenhum técnico cadastrado no sistema.</p>
          </Card>
        ) : (
          <div className="space-y-8">
            {/* Seletor de Técnico */}
            <div className="flex flex-wrap items-center gap-3 bg-white p-4 rounded-2xl border border-[#e7ebf2] shadow-sm">
              <span className="text-sm font-semibold text-[#17243c]">Selecione o técnico:</span>
              <div className="flex flex-wrap gap-2">
                {technicians.map((t: any) => {
                  const isSelected = (techId === t.id);
                  return (
                    <Button
                      key={t.id}
                      variant={isSelected ? "default" : "outline"}
                      size="sm"
                      onClick={() => setSelectedTechId(t.id)}
                      className={`rounded-xl text-xs font-semibold ${isSelected ? "bg-[#10213f] text-white" : "border-[#e7ebf2]"}`}
                    >
                      {t.name || t.email}
                    </Button>
                  );
                })}
              </div>
            </div>

            {activeTech && (
              <div className="grid lg:grid-cols-3 gap-6">
                {/* Ferramentas */}
                <Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl">
                  <CardHeader className="pb-3 border-b border-[#e7ebf2] flex flex-row items-center justify-between">
                    <CardTitle className="text-base font-bold flex items-center gap-2">
                      <Wrench className="h-4 w-4 text-[#1456d9]" /> Ferramentas ({techTools.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-5 space-y-4">
                    {techTools.length === 0 ? (
                      <p className="text-xs text-[#8390a7]">Nenhuma ferramenta vinculada a este técnico.</p>
                    ) : (
                      <div className="space-y-3">
                        {techTools.map((tool: any) => {
                          const toolRequests = allRequests.filter((r: any) => r.itemType === "tool" && r.itemId === tool.id);
                          return (
                            <div key={tool.id} className="p-3 rounded-xl border border-[#e7ebf2] bg-[#f9fafc] space-y-2">
                              <div className="flex items-center justify-between gap-3">
                                <div>
                                  <p className="font-semibold text-xs text-[#17243c]">{tool.name}</p>
                                  <p className="text-[11px] text-[#8390a7]">Série: {tool.serialNumber || "—"} · {tool.condition}</p>
                                </div>
                                {isAdmin && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => updateToolMut.mutate({ id: tool.id, technicianId: 0 })}
                                    className="h-7 text-[11px] rounded-lg text-red-600 hover:bg-red-50 shrink-0"
                                  >
                                    Desvincular
                                  </Button>
                                )}
                              </div>
                              {tool.publicNote && (
                                <div className="text-[11px] bg-white p-2 rounded-lg border border-[#e7ebf2] text-[#17243c]">
                                  <span className="font-bold text-[#1456d9]">Observação:</span> {tool.publicNote}
                                </div>
                              )}
                              {toolRequests.length > 0 && (
                                <div className="space-y-1 pt-1 border-t border-[#e7ebf2]">
                                  <p className="text-[10px] font-bold text-[#8390a7] uppercase">Solicitações ({toolRequests.length})</p>
                                  {toolRequests.map((req: any) => (
                                    <div key={req.id} className="text-[11px] bg-amber-50/60 p-2 rounded-lg border border-amber-200 text-[#17243c]">
                                      <div className="flex items-center justify-between font-semibold">
                                        <span className="text-amber-800">#{req.id} - {req.type}</span>
                                        <Badge className="text-[9px] h-4 px-1.5">{req.status}</Badge>
                                      </div>
                                      <p className="text-[11px] mt-0.5 text-[#60708d]">{req.reason}</p>
                                      {req.responseNote && (
                                        <p className="text-[10px] mt-1 text-[#159a78] font-medium">Gestor: {req.responseNote}</p>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {isAdmin && (
                      <div className="pt-3 border-t border-[#e7ebf2] space-y-2">
                        <p className="text-xs font-semibold text-[#8390a7]">Vincular ferramenta disponível:</p>
                        <Input
                          placeholder="Pesquisar por nome ou série..."
                          value={toolSearchTerm}
                          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setToolSearchTerm(e.target.value)}
                          className="h-8 text-xs rounded-xl"
                        />
                        <div className="max-h-40 overflow-y-auto space-y-1 border border-[#e7ebf2] rounded-xl p-1 bg-white">
                          {filteredAvailableTools.length === 0 ? (
                            <p className="text-[11px] text-[#8390a7] text-center py-2">Nenhuma ferramenta encontrada.</p>
                          ) : filteredAvailableTools.map((tool: any) => (
                            <div
                              key={tool.id}
                              onClick={() => {
                                updateToolMut.mutate({ id: tool.id, technicianId: activeTech.id });
                                setToolSearchTerm("");
                              }}
                              className="flex items-center justify-between p-2 rounded-lg hover:bg-slate-50 cursor-pointer text-xs transition-colors"
                            >
                              <div className="min-w-0">
                                <span className="font-semibold text-[#17243c]">{tool.name}</span>
                                <span className="block text-[11px] text-[#8390a7]">Série: {tool.serialNumber || "sem série"}</span>
                              </div>
                              <span className="text-[10px] text-[#1456d9] font-medium bg-blue-50 px-2 py-0.5 rounded-md shrink-0 ml-2">Vincular</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Veículos */}
                <Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl">
                  <CardHeader className="pb-3 border-b border-[#e7ebf2] flex flex-row items-center justify-between">
                    <CardTitle className="text-base font-bold flex items-center gap-2">
                      <CarFront className="h-4 w-4 text-[#159a78]" /> Veículos ({techVehicles.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-5 space-y-4">
                    {techVehicles.length === 0 ? (
                      <p className="text-xs text-[#8390a7]">Nenhum veículo vinculado a este técnico.</p>
                    ) : (
                      <div className="space-y-3">
                        {techVehicles.map((vehicle: any) => (
                          <div key={vehicle.id} className="p-3 rounded-xl border border-[#e7ebf2] bg-[#f9fafc] flex items-center justify-between gap-3">
                            <div>
                              <p className="font-semibold text-xs text-[#17243c]">{vehicle.model} ({vehicle.plate})</p>
                              <p className="text-[11px] text-[#8390a7]">Ano: {vehicle.year || "—"}</p>
                            </div>
                            {isAdmin && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => updateVehicleMut.mutate({ id: vehicle.id, technicianId: 0 })}
                                className="h-7 text-[11px] rounded-lg text-red-600 hover:bg-red-50"
                              >
                                Desvincular
                              </Button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {isAdmin && (
                      <div className="pt-3 border-t border-[#e7ebf2] space-y-2">
                        <p className="text-xs font-semibold text-[#8390a7]">Vincular veículo disponível:</p>
                        <Input
                          placeholder="Pesquisar por modelo ou placa..."
                          value={vehicleSearchTerm}
                          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setVehicleSearchTerm(e.target.value)}
                          className="h-8 text-xs rounded-xl"
                        />
                        <div className="max-h-40 overflow-y-auto space-y-1 border border-[#e7ebf2] rounded-xl p-1 bg-white">
                          {filteredAvailableVehicles.length === 0 ? (
                            <p className="text-[11px] text-[#8390a7] text-center py-2">Nenhum veículo encontrado.</p>
                          ) : filteredAvailableVehicles.map((vehicle: any) => (
                            <div
                              key={vehicle.id}
                              onClick={() => {
                                updateVehicleMut.mutate({ id: vehicle.id, technicianId: activeTech.id });
                                setVehicleSearchTerm("");
                              }}
                              className="flex items-center justify-between p-2 rounded-lg hover:bg-slate-50 cursor-pointer text-xs transition-colors"
                            >
                              <div className="min-w-0">
                                <span className="font-semibold text-[#17243c]">{vehicle.model}</span>
                                <span className="block text-[11px] text-[#8390a7]">Placa: {vehicle.plate || "sem placa"}</span>
                              </div>
                              <span className="text-[10px] text-[#159a78] font-medium bg-emerald-50 px-2 py-0.5 rounded-md shrink-0 ml-2">Vincular</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* EPIs */}
                <Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl">
                  <CardHeader className="pb-3 border-b border-[#e7ebf2] flex flex-row items-center justify-between">
                    <CardTitle className="text-base font-bold flex items-center gap-2">
                      <ShieldCheck className="h-4 w-4 text-[#d38b13]" /> EPIs ({techEpis.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-5 space-y-4">
                    {techEpis.length === 0 ? (
                      <p className="text-xs text-[#8390a7]">Nenhum EPI vinculado a este técnico.</p>
                    ) : (
                      <div className="space-y-3">
                        {techEpis.map((epi: any) => {
                          const epiRequests = allRequests.filter((r: any) => r.itemType === "epi" && r.itemId === epi.id);
                          return (
                            <div key={epi.id} className="p-3 rounded-xl border border-[#e7ebf2] bg-[#f9fafc] space-y-2">
                              <div className="flex items-center justify-between gap-3">
                                  <div>
                                  <p className="font-semibold text-xs text-[#17243c]">{epi.name}</p>
                                  {epi.caNumber && (
                                    <p className="text-[11px] text-[#8390a7]">CA: {epi.caNumber}</p>
                                  )}
                                  <Badge className="mt-1 text-[10px] rounded-full bg-blue-100 text-blue-800 hover:bg-blue-100">Em uso no estoque do técnico</Badge>
                                </div>
                                {isAdmin && (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => updateEpiMut.mutate({ id: epi.id, technicianId: 0 })}
                                    className="h-7 text-[11px] rounded-lg text-red-600 hover:bg-red-50 shrink-0"
                                  >
                                    Desvincular
                                  </Button>
                                )}
                              </div>
                              {epi.note && (
                                <div className="text-[11px] bg-white p-2 rounded-lg border border-[#e7ebf2] text-[#17243c]">
                                  <span className="font-bold text-[#1456d9]">Observação:</span> {epi.note}
                                </div>
                              )}
                              {epiRequests.length > 0 && (
                                <div className="space-y-1 pt-1 border-t border-[#e7ebf2]">
                                  <p className="text-[10px] font-bold text-[#8390a7] uppercase">Solicitações ({epiRequests.length})</p>
                                  {epiRequests.map((req: any) => (
                                    <div key={req.id} className="text-[11px] bg-amber-50/60 p-2 rounded-lg border border-amber-200 text-[#17243c]">
                                      <div className="flex items-center justify-between font-semibold">
                                        <span className="text-amber-800">#{req.id} - {req.type}</span>
                                        <Badge className="text-[9px] h-4 px-1.5">{req.status}</Badge>
                                      </div>
                                      <p className="text-[11px] mt-0.5 text-[#60708d]">{req.reason}</p>
                                      {req.responseNote && (
                                        <p className="text-[10px] mt-1 text-[#159a78] font-medium">Gestor: {req.responseNote}</p>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {isAdmin && (
                      <div className="pt-3 border-t border-[#e7ebf2] space-y-2">
                        <p className="text-xs font-semibold text-[#8390a7]">Vincular EPI disponível:</p>
                        <Input
                          placeholder="Pesquisar por nome ou CA..."
                          value={epiSearchTerm}
                          onChange={(e: React.ChangeEvent<HTMLInputElement>) => setEpiSearchTerm(e.target.value)}
                          className="h-8 text-xs rounded-xl"
                        />
                        <div className="max-h-40 overflow-y-auto space-y-1 border border-[#e7ebf2] rounded-xl p-1 bg-white">
                          {filteredAvailableEpis.length === 0 ? (
                            <p className="text-[11px] text-[#8390a7] text-center py-2">Nenhum EPI encontrado.</p>
                          ) : (
                            filteredAvailableEpis.map((e: any) => (
                                  <div
                                    key={e.id}
                                    onClick={() => {
                                      updateEpiMut.mutate({ id: e.id, technicianId: activeTech.id });
                                      setEpiSearchTerm("");
                                    }}
                                    className="flex items-center justify-between p-2 rounded-lg hover:bg-slate-50 cursor-pointer text-xs transition-colors"
                                  >
                                    <div>
                                      <span className="font-semibold text-[#17243c]">{e.name}</span>
                                      {e.caNumber && <span className="text-[11px] text-[#8390a7] ml-2">CA: {e.caNumber}</span>}
                                    </div>
                                    <span className="text-[10px] text-[#159a78] font-medium bg-emerald-50 px-2 py-0.5 rounded-md">Vincular</span>
                                  </div>
                                ))
                            )}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
