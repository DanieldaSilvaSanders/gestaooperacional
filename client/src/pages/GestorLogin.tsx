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

export default function GestorLogin() {
  const [, setLocation] = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const gestorLogin = trpc.auth.gestorLogin.useMutation();
  const utils = trpc.useUtils();

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!email || !password) {
      toast.error("Preencha email e senha");
      return;
    }

    setLoading(true);
    
    try {
      const result = await gestorLogin.mutateAsync({ email, password });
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
      setLocation("/admin/solicitacoes");
    } catch (err) {
      toast.error("Não foi possível validar o acesso. Tente novamente.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1a3050] via-[#1e3a5f] to-[#0d1f3c] flex items-center justify-center p-4">
      {/* Background decoration */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-[#1456d9] rounded-full mix-blend-multiply filter blur-3xl opacity-10" />
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-[#1456d9] rounded-full mix-blend-multiply filter blur-3xl opacity-10" />
      </div>

      <Card className="border-0 shadow-2xl rounded-3xl max-w-md w-full relative z-10 bg-white/95 backdrop-blur">
        <CardHeader className="text-center pb-6">
          <div className="flex items-center justify-center gap-3 mb-4">
            <div className="h-12 w-12 rounded-xl bg-gradient-to-br from-[#1456d9] to-[#0d3fa0] flex items-center justify-center">
              <Lock className="h-7 w-7 text-white" />
            </div>
            <span className="text-3xl font-bold bg-gradient-to-r from-[#1456d9] to-[#0d3fa0] bg-clip-text text-transparent">GO</span>
          </div>
          <CardTitle className="text-2xl font-bold text-[#17243c]">Acesso Gestor</CardTitle>
          <p className="text-sm text-[#8390a7] mt-3">Gestão Operacional - Painel Administrativo</p>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleLogin} className="space-y-5">
            {/* Login */}
            <div className="space-y-2">
              <Label htmlFor="email" className="text-sm font-semibold text-[#17243c]">
                Login do Gestor
              </Label>
              <div className="relative">
                <Mail className="absolute left-3 top-3.5 h-5 w-5 text-[#8390a7]" />
                <Input
                  id="email"
                  type="text"
                  placeholder="Digite seu login"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="pl-10 h-11 rounded-lg border border-[#dfe6f2] bg-white focus:border-[#1456d9] focus:ring-2 focus:ring-[#1456d9]/20"
                />
              </div>
            </div>

            {/* Password */}
            <div className="space-y-2">
              <Label htmlFor="password" className="text-sm font-semibold text-[#17243c]">
                Senha
              </Label>
              <div className="relative">
                <Lock className="absolute left-3 top-3.5 h-5 w-5 text-[#8390a7]" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="pl-10 pr-10 h-11 rounded-lg border border-[#dfe6f2] bg-white focus:border-[#1456d9] focus:ring-2 focus:ring-[#1456d9]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-3.5 text-[#8390a7] hover:text-[#17243c] transition"
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            {/* Login Button */}
            <Button
              type="submit"
              disabled={loading}
              className="w-full h-11 bg-gradient-to-r from-[#1456d9] to-[#0d3fa0] hover:from-[#0d3fa0] hover:to-[#082a70] text-white font-semibold rounded-lg mt-8 transition-all"
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Entrando...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <LogIn className="h-5 w-5" />
                  Entrar
                </span>
              )}
            </Button>
          </form>

          <div className="mt-6 pt-6 border-t border-[#dfe6f2]">
            <p className="text-xs text-center text-[#8390a7]">
              ✓ Ambiente seguro para gestores<br/>
              ✓ Acesso exclusivo ao painel administrativo
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
