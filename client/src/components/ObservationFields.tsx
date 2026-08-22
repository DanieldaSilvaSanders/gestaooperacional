import { Eye, EyeOff } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export type ObservationValues = {
  publicNote?: string | null;
  privateNote?: string | null;
};

type ObservationFieldsProps = {
  publicValue: string;
  privateValue: string;
  onPublicChange: (value: string) => void;
  onPrivateChange: (value: string) => void;
  showPrivate: boolean;
  publicPlaceholder?: string;
  privatePlaceholder?: string;
};

export function ObservationFields({
  publicValue,
  privateValue,
  onPublicChange,
  onPrivateChange,
  showPrivate,
  publicPlaceholder = "Informação que todos os utilizadores da equipe podem consultar.",
  privatePlaceholder = "Informação interna, visível somente ao gestor responsável.",
}: ObservationFieldsProps) {
  return (
    <div className="space-y-3 rounded-2xl border border-[#e7ebf2] bg-[#fbfcfe] p-3">
      <div className="space-y-1.5">
        <Label className="flex items-center gap-2 text-sm font-semibold text-[#17243c]">
          <Eye className="h-4 w-4 text-[#159a78]" />
          Observação pública
          <span className="text-[10px] font-normal uppercase tracking-wide text-[#159a78]">visível à equipe</span>
        </Label>
        <Textarea
          value={publicValue}
          onChange={(event) => onPublicChange(event.target.value)}
          placeholder={publicPlaceholder}
          rows={3}
          className="bg-white"
        />
        <p className="text-[11px] leading-4 text-[#8390a7]">O gestor pode registrar aqui uma informação que ficará disponível para os utilizadores autorizados desta equipe.</p>
      </div>

      {showPrivate && (
        <div className="space-y-1.5 border-t border-[#e7ebf2] pt-3">
          <Label className="flex items-center gap-2 text-sm font-semibold text-[#17243c]">
            <EyeOff className="h-4 w-4 text-[#c64b68]" />
            Observação privada
            <span className="text-[10px] font-normal uppercase tracking-wide text-[#c64b68]">somente gestor</span>
          </Label>
          <Textarea
            value={privateValue}
            onChange={(event) => onPrivateChange(event.target.value)}
            placeholder={privatePlaceholder}
            rows={3}
            className="border-[#f1cbd5] bg-white"
          />
          <p className="text-[11px] leading-4 text-[#8390a7]">Este conteúdo nunca é enviado para técnicos, auxiliares ou outros utilizadores operacionais.</p>
        </div>
      )}
    </div>
  );
}

type ObservationSummaryProps = ObservationValues & {
  legacyNote?: string | null;
  canViewPrivate?: boolean;
  className?: string;
};

export function ObservationSummary({ publicNote, privateNote, legacyNote, canViewPrivate = false, className = "" }: ObservationSummaryProps) {
  const visiblePublicNote = publicNote || legacyNote || "";
  const hasPrivateNote = canViewPrivate && Boolean(privateNote);
  if (!visiblePublicNote && !hasPrivateNote) return null;

  return (
    <div className={`space-y-2 rounded-xl border border-[#e7ebf2] bg-[#fbfcfe] p-3 ${className}`}>
      {visiblePublicNote && (
        <div>
          <p className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-[#159a78]"><Eye className="h-3.5 w-3.5" /> Observação pública</p>
          <p className="whitespace-pre-wrap text-xs leading-5 text-[#40516d]">{visiblePublicNote}</p>
        </div>
      )}
      {hasPrivateNote && (
        <div className="border-t border-[#f1d9df] pt-2">
          <p className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide text-[#c64b68]"><EyeOff className="h-3.5 w-3.5" /> Observação privada do gestor</p>
          <p className="whitespace-pre-wrap text-xs leading-5 text-[#40516d]">{privateNote}</p>
        </div>
      )}
    </div>
  );
}
