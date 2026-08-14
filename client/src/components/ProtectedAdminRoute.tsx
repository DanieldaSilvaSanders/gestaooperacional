import { ReactNode, useEffect } from "react";
import { useLocation } from "wouter";
import { useAuth } from "@/_core/hooks/useAuth";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface ProtectedAdminRouteProps {
  children: ReactNode;
}

export function ProtectedAdminRoute({ children }: ProtectedAdminRouteProps) {
  const { user, loading } = useAuth();
  const [, setLocation] = useLocation();

  const isAdmin = user?.role === "admin";

  useEffect(() => {
    if (!loading && !isAdmin) {
      setLocation("/");
    }
  }, [loading, isAdmin, setLocation]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f5f7fb] flex items-center justify-center p-4">
        <div className="text-center">
          <div className="h-8 w-8 border-4 border-[#1456d9] border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-[#8390a7]">Carregando...</p>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="min-h-screen bg-[#f5f7fb] flex items-center justify-center p-4">
        <Card className="border-0 shadow-lg rounded-2xl max-w-md w-full">
          <CardContent className="p-8 text-center">
            <div className="text-red-600 text-4xl mb-4">⛔</div>
            <h2 className="text-xl font-bold mb-2">Acesso Negado</h2>
            <p className="text-[#8390a7] mb-6">Apenas gestores podem acessar esta página.</p>
            <Button 
              onClick={() => setLocation("/")} 
              className="w-full bg-[#1456d9] hover:bg-[#0d3fa0]"
            >
              Voltar ao início
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
}
