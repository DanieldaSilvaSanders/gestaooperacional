import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { ArrowLeft, BarChart3, Camera, LayoutDashboard, Settings, ShieldCheck, Users, Wrench } from "lucide-react";
import { LOGO_STORAGE_KEY, notifyAppLogoUpdated } from "@/components/AppLogo";
import { useState, useEffect } from "react";

export default function SettingsPage() {
  const { user, loading } = useAuth();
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
  const isAdmin = user?.role === "admin";

  return (
    <div className="min-h-screen bg-[#f5f7fb] text-[#17243c] flex">
      <aside className="hidden lg:flex w-[250px] bg-[#10213f] text-white flex-col px-5 py-7 shrink-0">
        <div className="flex items-center gap-3 px-2 mb-12">
          {logoUrl ? (
            <img src={logoUrl} alt="Logo" className="h-10 w-10 rounded-xl object-cover" />
          ) : (
            <div className="h-10 w-10 rounded-xl bg-[#d9f36a] text-[#10213f] grid place-items-center font-black text-lg">GO</div>
          )}
          <div>
            <p className="font-bold tracking-tight text-sm">Gestão Operacional</p>
          </div>
        </div>
        <p className="px-3 text-[10px] font-bold tracking-[.2em] text-white/40 uppercase mb-3">Workspace</p>
        <nav className="space-y-1">
          <button onClick={() => window.location.href = '/'} className="w-full flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-white/60 hover:bg-white/7 hover:text-white">
            <LayoutDashboard className="h-[18px] w-[18px]"/><span>Visão geral</span>
          </button>
        </nav>
        {isAdmin && (
          <>
            <p className="px-3 text-[10px] font-bold tracking-[.2em] text-white/40 uppercase mt-9 mb-3">Gestão</p>
            <button onClick={() => window.location.href = '/admin/usuarios'} className="w-full flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-white/60 hover:bg-white/7 hover:text-white">
              <Users className="h-[18px] w-[18px]"/>Usuários e acessos
            </button>
            <button onClick={() => window.location.href = '/admin/solicitacoes'} className="w-full flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-white/60 hover:bg-white/7 hover:text-white">
              <BarChart3 className="h-[18px] w-[18px]"/>Revisar solicitações
            </button>
            <button className="w-full flex items-center gap-3 rounded-xl px-3 py-3 text-sm bg-white/12 text-white font-semibold">
              <Settings className="h-[18px] w-[18px]"/>Configurações
            </button>
          </>
        )}
      </aside>

      <main className="flex-1 min-w-0 p-6 md:p-10 max-w-[1200px] mx-auto">
        <div className="flex items-center gap-4 mb-6">
          <Button onClick={() => window.location.href = '/'} variant="outline" className="rounded-xl gap-2">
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
                  accept="image/*"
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
