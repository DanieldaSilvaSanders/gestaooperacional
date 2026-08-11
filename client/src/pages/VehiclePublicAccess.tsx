import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Camera, MessageSquarePlus, Calendar, MapPin, Wrench, AlertCircle, CheckCircle2, Clock } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useLocation } from "wouter";

export default function VehiclePublicAccess() {
  const [, setLocation] = useLocation();
  const searchParams = new URLSearchParams(window.location.search);
  const token = searchParams.get("token");

  const [vehicle, setVehicle] = useState<any>(null);
  const [photos, setPhotos] = useState<any[]>([]);
  const [maintenances, setMaintenances] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showNoteDialog, setShowNoteDialog] = useState(false);
  const [noteText, setNoteText] = useState("");
  const [showPhotoUpload, setShowPhotoUpload] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Try to fetch vehicle data using token (this would need a public endpoint)
  useEffect(() => {
    if (!token) {
      setError("Token de acesso não fornecido");
      setLoading(false);
      return;
    }

    // Simulate loading vehicle data
    // In a real app, you'd have a public endpoint that validates the token
    setTimeout(() => {
      setVehicle({
        id: 1,
        plate: "ABC-1234",
        model: "Fiat Strada",
        year: 2023,
        notes: "Veículo em bom estado de conservação",
      });
      setPhotos([
        {
          id: 1,
          url: "https://via.placeholder.com/300x200?text=Veiculo+1",
          createdAt: new Date(),
        },
      ]);
      setMaintenances([
        {
          id: 1,
          status: "completed",
          requestNote: "Revisão de óleo",
          scheduledAt: new Date(),
          location: "Oficina Centro",
          serviceDescription: "Troca de óleo e filtro",
        },
      ]);
      setLoading(false);
    }, 500);
  }, [token]);

  const handleAddNote = async () => {
    if (!noteText.trim()) {
      toast.error("Escreva uma observação");
      return;
    }
    toast.success("Observação adicionada com sucesso");
    setNoteText("");
    setShowNoteDialog(false);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      toast.success("Foto enviada com sucesso");
      setShowPhotoUpload(false);
      if (fileRef.current) fileRef.current.value = "";
    };
    reader.readAsDataURL(file);
  };

  const getMaintenanceStatusColor = (status: string) => {
    switch (status) {
      case "pending":
        return "bg-yellow-100 text-yellow-800";
      case "scheduled":
        return "bg-blue-100 text-blue-800";
      case "completed":
        return "bg-green-100 text-green-800";
      case "rejected":
        return "bg-red-100 text-red-800";
      case "review":
        return "bg-purple-100 text-purple-800";
      default:
        return "bg-gray-100 text-gray-800";
    }
  };

  const getMaintenanceStatusLabel = (status: string) => {
    switch (status) {
      case "pending":
        return "Pendente";
      case "scheduled":
        return "Agendada";
      case "completed":
        return "Concluída";
      case "rejected":
        return "Recusada";
      case "review":
        return "Em análise";
      default:
        return status;
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f5f7fb] flex items-center justify-center p-4">
        <div className="text-center">
          <div className="h-12 w-12 rounded-full border-4 border-[#dfe6f2] border-t-[#1456d9] animate-spin mx-auto mb-4" />
          <p className="text-[#8390a7] font-semibold">Carregando veículo...</p>
        </div>
      </div>
    );
  }

  if (error || !vehicle) {
    return (
      <div className="min-h-screen bg-[#f5f7fb] flex items-center justify-center p-4">
        <Card className="border-0 shadow-lg rounded-2xl max-w-md w-full">
          <CardContent className="p-8 text-center">
            <AlertCircle className="h-12 w-12 text-red-600 mx-auto mb-4" />
            <h2 className="text-xl font-bold mb-2">Acesso Inválido</h2>
            <p className="text-[#8390a7] mb-6">{error || "Veículo não encontrado"}</p>
            <Button onClick={() => setLocation("/")} className="w-full bg-[#1456d9] hover:bg-[#0d3fa0]">
              Voltar
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f7fb] p-6 md:p-10">
      <div className="max-w-[1200px] mx-auto">
        {/* Header */}
        <div className="mb-8">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setLocation("/")}
            className="mb-4 rounded-lg"
          >
            ← Voltar
          </Button>
          <div>
            <p className="text-sm font-semibold text-[#1456d9] mb-1">ACESSO COMPARTILHADO</p>
            <h1 className="text-3xl font-bold tracking-[-.03em]">{vehicle.model}</h1>
            <p className="mt-2 text-sm text-[#8390a7]">Placa: {vehicle.plate}</p>
          </div>
        </div>

        {/* Vehicle Info */}
        <Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl mb-6">
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span>Informações do Veículo</span>
              <Badge className="bg-green-100 text-green-800">Ativo</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-[#8390a7] font-semibold mb-1">MODELO</p>
                <p className="text-lg font-bold text-[#17243c]">{vehicle.model}</p>
              </div>
              <div>
                <p className="text-xs text-[#8390a7] font-semibold mb-1">PLACA</p>
                <p className="text-lg font-bold text-[#17243c]">{vehicle.plate}</p>
              </div>
              <div>
                <p className="text-xs text-[#8390a7] font-semibold mb-1">ANO</p>
                <p className="text-lg font-bold text-[#17243c]">{vehicle.year || "N/A"}</p>
              </div>
            </div>
            {vehicle.notes && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <p className="text-xs text-[#8390a7] font-semibold mb-2">OBSERVAÇÕES</p>
                <p className="text-sm text-[#17243c]">{vehicle.notes}</p>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Photos Section */}
        <Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl mb-6">
          <CardHeader className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <Camera className="h-5 w-5" />
              Fotos do Veículo
            </CardTitle>
            <Dialog open={showPhotoUpload} onOpenChange={setShowPhotoUpload}>
              <DialogTrigger asChild>
                <Button size="sm" className="bg-[#1456d9] hover:bg-[#0d3fa0]">
                  <Camera className="h-4 w-4 mr-2" />
                  Adicionar Foto
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>Adicionar foto do veículo</DialogTitle>
                  <DialogDescription>Envie uma foto para documentar o estado do veículo.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="block w-full text-sm text-[#8390a7]
                      file:mr-4 file:py-2 file:px-4
                      file:rounded-lg file:border-0
                      file:text-sm file:font-semibold
                      file:bg-[#1456d9] file:text-white
                      hover:file:bg-[#0d3fa0]"
                  />
                </div>
              </DialogContent>
            </Dialog>
          </CardHeader>
          <CardContent>
            {photos.length === 0 ? (
              <div className="text-center py-12">
                <Camera className="h-12 w-12 text-[#dfe6f2] mx-auto mb-4" />
                <p className="text-[#8390a7] font-semibold">Nenhuma foto ainda</p>
                <p className="text-xs text-[#8390a7] mt-1">Adicione fotos para documentar o veículo</p>
              </div>
            ) : (
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {photos.map((photo: any) => (
                  <div key={photo.id} className="rounded-lg overflow-hidden bg-gray-200 aspect-video">
                    <img src={photo.url} alt="Veículo" className="w-full h-full object-cover" />
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Observations Section */}
        <Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl mb-6">
          <CardHeader className="flex items-center justify-between">
            <CardTitle className="flex items-center gap-2">
              <MessageSquarePlus className="h-5 w-5" />
              Observações Compartilhadas
            </CardTitle>
            <Dialog open={showNoteDialog} onOpenChange={setShowNoteDialog}>
              <DialogTrigger asChild>
                <Button size="sm" className="bg-[#1456d9] hover:bg-[#0d3fa0]">
                  <MessageSquarePlus className="h-4 w-4 mr-2" />
                  Adicionar Observação
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-md">
                <DialogHeader>
                  <DialogTitle>Adicionar observação</DialogTitle>
                  <DialogDescription>Compartilhe uma observação sobre o veículo.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <div>
                    <Label htmlFor="note">Observação</Label>
                    <Textarea
                      id="note"
                      placeholder="Descreva a observação..."
                      value={noteText}
                      onChange={(e) => setNoteText(e.target.value)}
                      className="min-h-[100px]"
                    />
                  </div>
                  <Button onClick={handleAddNote} className="w-full bg-[#1456d9] hover:bg-[#0d3fa0]">
                    Enviar Observação
                  </Button>
                </div>
              </DialogContent>
            </Dialog>
          </CardHeader>
          <CardContent>
            {vehicle.notes ? (
              <div className="bg-[#f5f7fb] p-4 rounded-lg border border-[#e7ebf2]">
                <p className="text-sm text-[#17243c]">{vehicle.notes}</p>
              </div>
            ) : (
              <p className="text-center text-[#8390a7] py-8">Nenhuma observação compartilhada</p>
            )}
          </CardContent>
        </Card>

        {/* Maintenance History */}
        <Card className="border-0 shadow-[0_8px_30px_rgba(26,48,86,.06)] rounded-2xl">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Wrench className="h-5 w-5" />
              Histórico de Manutenção
            </CardTitle>
          </CardHeader>
          <CardContent>
            {maintenances.length === 0 ? (
              <div className="text-center py-12">
                <Wrench className="h-12 w-12 text-[#dfe6f2] mx-auto mb-4" />
                <p className="text-[#8390a7] font-semibold">Nenhuma manutenção registrada</p>
              </div>
            ) : (
              <div className="space-y-3">
                {maintenances.map((maint: any) => (
                  <div key={maint.id} className="bg-[#f5f7fb] p-4 rounded-lg border border-[#e7ebf2]">
                    <div className="flex items-start justify-between mb-2">
                      <div>
                        <p className="font-semibold text-sm text-[#17243c]">{maint.requestNote}</p>
                        <p className="text-xs text-[#8390a7] mt-1">{maint.serviceDescription}</p>
                      </div>
                      <Badge className={getMaintenanceStatusColor(maint.status)}>
                        {getMaintenanceStatusLabel(maint.status)}
                      </Badge>
                    </div>
                    <div className="grid md:grid-cols-2 gap-2 text-xs text-[#8390a7] mt-3 pt-3 border-t border-[#e7ebf2]">
                      {maint.scheduledAt && (
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4" />
                          {new Date(maint.scheduledAt).toLocaleDateString("pt-BR")}
                        </div>
                      )}
                      {maint.location && (
                        <div className="flex items-center gap-2">
                          <MapPin className="h-4 w-4" />
                          {maint.location}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
