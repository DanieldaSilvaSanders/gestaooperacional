import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { trpc } from "@/lib/trpc";
import { History, Clock } from "lucide-react";

type ItemLogsModalProps = {
  itemType: string;
  itemId: number | null;
  itemName: string;
  isOpen: boolean;
  onClose: () => void;
};

export function ItemLogsModal({ itemType, itemId, itemName, isOpen, onClose }: ItemLogsModalProps) {
  const { data: logs = [], isLoading } = trpc.logs.list.useQuery(
    { itemType, itemId: itemId ?? 0 },
    { enabled: isOpen && itemId !== null }
  );

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-lg rounded-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base font-bold">
            <History className="h-5 w-5 text-[#1456d9]" /> Histórico de Movimentações: {itemName}
          </DialogTitle>
        </DialogHeader>
        <div className="space-y-3 mt-2 max-h-[60vh] overflow-y-auto pr-1">
          {isLoading ? (
            <div className="grid place-items-center py-10">
              <div className="h-6 w-6 rounded-full border-4 border-[#dfe6f2] border-t-[#1456d9] animate-spin" />
            </div>
          ) : logs.length === 0 ? (
            <div className="py-8 text-center text-sm text-[#8390a7]">
              Nenhum registro de movimentação encontrado para este item.
            </div>
          ) : (
            logs.map((log: any) => (
              <div key={log.id} className="p-3 rounded-xl border border-[#e7ebf2] bg-[#f8fafd] flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Badge variant={log.action === "Atribuído" ? "default" : "destructive"} className="text-[10px] rounded-full">
                      {log.action}
                    </Badge>
                    <span className="text-xs font-semibold text-[#17243c]">
                      {log.technicianName ? `Técnico: ${log.technicianName}` : "Removido do técnico"}
                    </span>
                  </div>
                  {log.note && <p className="text-xs text-[#60708d]">{log.note}</p>}
                </div>
                <div className="text-[11px] text-[#8390a7] flex items-center gap-1 shrink-0">
                  <Clock className="h-3 w-3" />
                  {new Date(log.createdAt).toLocaleString("pt-BR")}
                </div>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
