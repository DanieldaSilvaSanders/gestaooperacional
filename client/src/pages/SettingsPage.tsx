import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { ArrowLeft, Camera } from "lucide-react";
import { TopNav } from "@/components/TopNav";
import { IMAGE_FILE_ACCEPT } from "@/lib/imageUtils";
import { LOGO_STORAGE_KEY, notifyAppLogoUpdated } from "@/components/AppLogo";
import { useState, useEffect } from "react";
import { useLocation } from "wouter";

export default function SettingsPage() {
  const { user, loading } = useAuth();
  const [, setLocation] = useLocation();
  const [logoUrl, setLogoUrl] = useState(() => localStorage.getItem(LOGO_STORAGE_KEY) || "");
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem(LOGO_STORAGE_KEY);
    if (saved) setLogoUrl(saved);
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        setLogoUrl(result);
        localStorage.setItem(LOGO_STORAGE_KEY, result);
        notifyAppLogoUpdated();
        toast.success("Foto/Logo atualizada com sucesso!");
        setUploading(false);
      };
      reader.onerror = () => {
        toast.error("Erro ao ler imagem");
        setUploading(false);
      };
      reader.readAsDataURL(file);
    } catch {
      toast.error("Erro ao enviar imagem");
      setUploading(false);
    }
  };

  if (loading) return <div className="min-h-screen grid place-items-center bg-[#f5f7fb]">Carregando...</div>;
  return (
    <div className="min-h-screen bg-[#f5f7fb] text-[#17243c]">
      <TopNav />
      <main className="mx-auto min-w-0 max-w-[1200px] p-6 md:p-10">
        <div className="flex items-center gap-4 mb-6">
          <Button onClick={() => setLocation('/')} variant="outline" className="rounded-xl gap-2">
            <ArrowLeft className="h-4 w-4"/> Voltar
          </Button>
          <div>
            <h1 className="text-2xl font-bold">Configurações do Sistema</h1>
            <p className="text-sm text-[#8390a7]">Gerencie a identidade visual e as preferências da aplicação.</p>
          </div>
        </div>

        <Card className="border-0 shadow-lg rounded-2xl">
          <CardHeader>
            <CardTitle>Logotipo / Foto do Sistema</CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <p className="text-sm text-[#8390a7]">
              Esta imagem aparecerá no canto superior esquerdo da barra lateral do sistema, substituindo o ícone padrão.
            </p>

            <div className="flex items-center gap-6">
              <div className="h-20 w-20 rounded-2xl bg-[#10213f] border border-[#e7ebf2] grid place-items-center overflow-hidden shadow-md">
                {logoUrl ? (
                  <img src={logoUrl} alt="Logo personalizada" className="h-full w-full object-cover" />
                ) : (
                  <span className="text-[#d9f36a] font-black text-2xl">GO</span>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="logo-upload" className="cursor-pointer inline-flex items-center gap-2 rounded-xl bg-[#1456d9] hover:bg-[#0f45b0] text-white px-4 py-2.5 text-sm font-semibold transition shadow">
                  <Camera className="h-4 w-4" />
                  {uploading ? "Carregando..." : "Escolher nova imagem"}
                </Label>
                <Input
                  id="logo-upload"
                  type="file"
                  accept={IMAGE_FILE_ACCEPT}
                  className="hidden"
                  onChange={handleFileChange}
                />
                {logoUrl && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-red-600 hover:text-red-700 hover:bg-red-50 ml-2"
                    onClick={() => {
                      setLogoUrl("");
                      localStorage.removeItem(LOGO_STORAGE_KEY);
                      notifyAppLogoUpdated();
                      toast.success("Logotipo redefinido para o padrão");
                    }}
                  >
                    Remover imagem
                  </Button>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
