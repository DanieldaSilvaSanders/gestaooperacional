import { useState } from "react";
import { useLocation } from "wouter";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Lock, Mail, Eye, EyeOff, LogIn } from "lucide-react";
import { COOKIE_NAME } from "@shared/const";
import { COOKIE_NAME } from "@shared/const";

export default function TechnicianLogin() {
  const [, setLocation] = useLocation();
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const tecnicoLogin = trpc.auth.tecnicoLogin.useMutation();
  const utils = trpc.useUtils();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!login || !password) {
      toast.error("Informe seu login e senha.");
      return;
    }

    setLoading(true);
    try {
      const result = await tecnicoLogin.mutateAsync({ login, password });
      if (!result.success) {
        toast.error(result.message);
        return;
      }

      if ((result as any).sessionToken) {
        try {
          sessionStorage.setItem("manus-cookie", `${COOKIE_NAME}=${(result as any).sessionToken}`);
        } catch {}
      }
      utils.auth.me.setData(undefined, result.user);
      await utils.auth.me.invalidate();
      toast.success("Login realizado com sucesso!");
      setLocation("/");
    } catch (err: any) {
      toast.error(err.message || "Erro ao realizar login.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#10213f] flex items-center justify-center p-4">
      <Card className="border-0 shadow-2xl rounded-3xl max-w-md w-full bg-white text-[#17243c]">
        <CardHeader className="text-center pb-6">
          <div className="flex items-center justify-center gap-3 mb-4">
            <div className="h-12 w-12 rounded-xl bg-[#d9f36a] text-[#10213f] flex items-center justify-center font-black">
              GO
            </div>
          </div>
          <CardTitle className="text-2xl font-bold">Acesso do Técnico</CardTitle>
          <p className="text-sm text-[#8390a7] mt-1">Informe o login e a senha definidos pelo seu gestor.</p>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="login">Login</Label>
              <div className="relative">
                <User className="absolute left-3 top-3.5 h-5 w-5 text-[#8390a7]" />
                <Input
                  id="login"
                  placeholder="ex: joao.silva"
                  value={login}
                  onChange={(e) => setLogin(e.target.value)}
                  className="pl-10 h-11 rounded-xl"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Senha</Label>
              <div className="relative">
                <Lock className="absolute left-3 top-3.5 h-5 w-5 text-[#8390a7]" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-10 pr-10 h-11 rounded-xl"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-3.5 text-[#8390a7]"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-xl bg-[#1456d9] hover:bg-[#0f45b0] text-white font-semibold mt-2"
            >
              {loading ? "Entrando..." : <span className="flex items-center gap-2"><LogIn className="h-5 w-5" /> Entrar no sistema</span>}
            </Button>
          </form>

          <Button
            type="button"
            variant="ghost"
            onClick={() => setLocation("/")}
            className="w-full mt-4 text-xs text-[#8390a7]"
          >
            <ArrowLeft className="h-3.5 w-3.5 mr-1" /> Voltar à seleção de acesso
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
