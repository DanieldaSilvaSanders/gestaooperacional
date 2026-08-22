import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { trpc } from "@/lib/trpc";
import { AlertCircle, Calendar, Camera, CheckCircle2, Clock, MapPin, Wrench } from "lucide-react";
import { useMemo } from "react";
import { useLocation } from "wouter";

const maintenanceLabels: Record<string, string> = {
  pending: "Pendente",
  scheduled: "Agendada",
  completed: "Concluída",
  rejected: "Recusada",
  review: "Em análise",
};

const maintenanceColors: Record<string, string> = {
  pending: "bg-yellow-100 text-yellow-800",
  scheduled: "bg-blue-100 text-blue-800",
  completed: "bg-green-100 text-green-800",
  rejected: "bg-red-100 text-red-800",
  review: "bg-purple-100 text-purple-800",
};

export default function VehiclePublicAccess() {
  const [, setLocation] = useLocation();
  const token = useMemo(() => new URLSearchParams(window.location.search).get("token")?.trim() ?? "", []);
  const vehicleQuery = trpc.vehicles.publicByToken.useQuery(
    { token: token || "invalid-token" },
    { enabled: Boolean(token), retry: false },
  );

  if (!token) {
    return <PublicError message="Token de acesso não fornecido." onBack={() => setLocation("/")} />;
  }

  if (vehicleQuery.isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f5f7fb] p-4">
        <div className="text-center"><div className="mx-auto mb-4 h-12 w-12 animate-spin rounded-full border-4 border-[#dfe6f2] border-t-[#1456d9]" /><p className="font-semibold text-[#8390a7]">Carregando veículo...</p></div>
      </div>
    );
  }

  if (vehicleQuery.error || !vehicleQuery.data) {
    const errorMessage = vehicleQuery.error?.message?.includes("Token de acesso inválido")
      ? "Token de acesso inválido."
      : vehicleQuery.error?.message?.includes("Veículo não encontrado")
        ? "Veículo não encontrado ou token expirado."
        : "Não foi possível validar este acesso.";
    return <PublicError message={errorMessage} onBack={() => setLocation("/")} />;
  }

  const { vehicle, photos, maintenances } = vehicleQuery.data;
  return (
    <div className="min-h-screen bg-[#f5f7fb] p-6 md:p-10">
      <div className="mx-auto max-w-[1200px]">
        <Button variant="outline" size="sm" onClick={() => setLocation("/")} className="mb-6 rounded-lg">← Voltar</Button>
        <div className="mb-8"><p className="mb-1 text-sm font-semibold text-[#1456d9]">ACESSO COMPARTILHADO</p><h1 className="text-3xl font-bold tracking-[-.03em]">{vehicle.model}</h1><p className="mt-2 text-sm text-[#8390a7]">Placa: {vehicle.plate}</p></div>

        <Card className="mb-6 rounded-2xl border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)]"><CardHeader><CardTitle className="flex items-center justify-between"><span>Informações do veículo</span><Badge className="bg-green-100 text-green-800">Ativo</Badge></CardTitle></CardHeader><CardContent className="space-y-4"><div className="grid gap-4 md:grid-cols-3"><Info label="Modelo" value={vehicle.model} /><Info label="Placa" value={vehicle.plate} /><Info label="Ano" value={vehicle.year ? String(vehicle.year) : "N/A"} /></div>{(vehicle.publicNote || vehicle.notes) && <div className="rounded-lg border border-blue-200 bg-blue-50 p-4"><p className="mb-2 text-xs font-semibold text-[#8390a7]">OBSERVAÇÃO PÚBLICA</p><p className="text-sm text-[#17243c] whitespace-pre-line">{vehicle.publicNote || vehicle.notes}</p></div>}</CardContent></Card>

        <Card className="mb-6 rounded-2xl border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)]"><CardHeader><CardTitle className="flex items-center gap-2"><Camera className="h-5 w-5" /> Fotos do veículo</CardTitle></CardHeader><CardContent>{photos.length === 0 ? <EmptyState icon={<Camera className="mx-auto mb-4 h-12 w-12 text-[#dfe6f2]" />} text="Nenhuma foto registrada." /> : <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{photos.map((photo) => {
          const normalizeUrl = (url: string) => {
            if (!url) return "";
            if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:")) return url;
            if (url.startsWith("/manus-storage/")) return url;
            if (url.startsWith("storage/")) return "/" + url;
            return "/manus-storage/" + url.replace(/^\/+/, "");
          };
          return (
            <div key={photo.id} className="aspect-video overflow-hidden rounded-lg bg-white border border-[#e7ebf2] p-2 flex items-center justify-center">
              <img src={normalizeUrl(photo.url)} alt={`Registro do veículo ${vehicle.model}`} className="max-h-full max-w-full object-contain rounded bg-white" loading="lazy" decoding="async" width={640} height={360} onError={(e) => { (e.target as HTMLElement).style.display = "none"; }} />
            </div>
          );
        })}</div>}</CardContent></Card>

        <Card className="rounded-2xl border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)]"><CardHeader><CardTitle className="flex items-center gap-2"><Wrench className="h-5 w-5" /> Histórico de manutenção</CardTitle></CardHeader><CardContent>{maintenances.length === 0 ? <EmptyState icon={<Wrench className="mx-auto mb-4 h-12 w-12 text-[#dfe6f2]" />} text="Nenhuma manutenção registrada." /> : <div className="space-y-3">{maintenances.map((maintenance) => <div key={maintenance.id} className="rounded-lg border border-[#e7ebf2] bg-[#f5f7fb] p-4"><div className="mb-2 flex items-start justify-between gap-3"><div><p className="text-sm font-semibold text-[#17243c]">{maintenance.requestNote || "Manutenção registrada"}</p><p className="mt-1 text-xs text-[#8390a7]">{maintenance.serviceDescription || "Sem descrição do serviço"}</p></div><Badge className={maintenanceColors[maintenance.status] || "bg-gray-100 text-gray-800"}>{maintenanceLabels[maintenance.status] || maintenance.status}</Badge></div><div className="mt-3 grid gap-2 border-t border-[#e7ebf2] pt-3 text-xs text-[#8390a7] md:grid-cols-2">{maintenance.scheduledAt && <div className="flex items-center gap-2"><Calendar className="h-4 w-4" />{new Date(maintenance.scheduledAt).toLocaleDateString("pt-BR")}</div>}{maintenance.location && <div className="flex items-center gap-2"><MapPin className="h-4 w-4" />{maintenance.location}</div>}</div></div>)}</div>}</CardContent></Card>
        <p className="mt-6 flex items-center justify-center gap-2 text-center text-xs text-[#8390a7]"><CheckCircle2 className="h-4 w-4 text-[#159a78]" /> Acesso público somente leitura.</p>
      </div>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) { return <div><p className="mb-1 text-xs font-semibold text-[#8390a7]">{label.toUpperCase()}</p><p className="text-lg font-bold text-[#17243c]">{value}</p></div>; }
function EmptyState({ icon, text }: { icon: React.ReactNode; text: string }) { return <div className="py-12 text-center"><div>{icon}</div><p className="font-semibold text-[#8390a7]">{text}</p></div>; }
function PublicError({ message, onBack }: { message: string; onBack: () => void }) { return <div className="flex min-h-screen items-center justify-center bg-[#f5f7fb] p-4"><Card className="w-full max-w-md rounded-2xl border-0 shadow-lg"><CardContent className="p-8 text-center"><AlertCircle className="mx-auto mb-4 h-12 w-12 text-red-600" /><h2 className="mb-2 text-xl font-bold">Acesso inválido</h2><p className="mb-6 text-[#8390a7]">{message}</p><Button onClick={onBack} className="w-full bg-[#1456d9] hover:bg-[#0d3fa0]">Voltar</Button></CardContent></Card></div>; }
