import { Eye, EyeOff } from "lucide-react";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { getObservationPreview, getTechnicianMessage } from "@/lib/observationUtils";

export type ObservationValues = {
  publicNote?: string | null;
  privateNote?: string | null;
  technicianNote?: string | null;
};

type ObservationFieldsProps = {
  publicValue: string;
  privateValue: string;
  onPublicChange: (value: string) => void;
  onPrivateChange: (value: string) => void;
  showPrivate: boolean;
  publicLabel?: string;
  publicVisibilityLabel?: string;
  publicPlaceholder?: string;
  privatePlaceholder?: string;
};

export function ObservationFields({
  publicValue,
  privateValue,
  onPublicChange,
  onPrivateChange,
  showPrivate,
  publicLabel = "Observação pública",
  publicVisibilityLabel = "visível à equipe",
  publicPlaceholder = "Informação que todos os utilizadores da equipe podem consultar.",
  privatePlaceholder = "Informação interna, visível somente ao gestor responsável.",
}: ObservationFieldsProps) {
  return (
    <div className="space-y-3 rounded-2xl border border-[#e7ebf2] bg-[#fbfcfe] p-3">
      <div className="space-y-1.5">
        <Label className="flex items-center gap-2 text-sm font-semibold text-[#17243c]">
          <Eye className="h-4 w-4 text-[#159a78]" />
          {publicLabel}
          <span className="text-[10px] font-normal uppercase tracking-wide text-[#159a78]">{publicVisibilityLabel}</span>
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

type ObservationMessageBoxProps = {
  label: string;
  value?: string | null;
  onChange?: (value: string) => void;
  readOnly?: boolean;
  placeholder?: string;
  helperText?: string;
  tone?: "manager" | "technician";
  showPrivate?: boolean;
  privateValue?: string;
  onPrivateChange?: (value: string) => void;
};

export function ObservationMessageBox({
  label,
  value = "",
  onChange,
  readOnly = false,
  placeholder = "Nenhuma observação registrada.",
  helperText,
  tone = "manager",
  showPrivate = false,
  privateValue = "",
  onPrivateChange,
}: ObservationMessageBoxProps) {
  const isTechnician = tone === "technician";
  const borderClass = isTechnician ? "border-[#dce8f6]" : "border-[#d9eadf]";
  const backgroundClass = isTechnician ? "bg-[#f7faff]" : "bg-[#f7fcf8]";
  const iconClass = isTechnician ? "border-[#1456d9]" : "text-[#159a78]";
  const message = value?.trim() ?? "";

  return (
    <div className={`space-y-1.5 rounded-2xl border ${borderClass} ${backgroundClass} p-3`}>
      <Label className="flex items-center gap-2 text-sm font-semibold text-[#17243c]">
        {isTechnician ? (
          <span aria-hidden="true" className={`h-4 w-4 rounded-full border-2 ${iconClass}`} />
        ) : (
          <Eye className={`h-4 w-4 ${iconClass}`} />
        )}
        {label}
      </Label>
      {readOnly ? (
        <div className="min-h-[76px] whitespace-pre-wrap break-words rounded-xl border border-[#e7ebf2] bg-white px-3 py-2 text-sm leading-5 text-[#40516d]">
          {message || <span className="text-[#9aa6b8]">{placeholder}</span>}
        </div>
      ) : (
        <Textarea
          value={value ?? ""}
          onChange={(event) => onChange?.(event.target.value)}
          placeholder={placeholder}
          rows={3}
          className="bg-white"
        />
      )}
      {showPrivate && (
        <div className="space-y-1.5 border-t border-[#f1d9df] pt-3">
          <Label className="flex items-center gap-2 text-[11px] font-semibold text-[#17243c]">
            <EyeOff className="h-3.5 w-3.5 text-[#c64b68]" /> Observação privada do gestor
          </Label>
          <Textarea
            value={privateValue}
            onChange={(event) => onPrivateChange?.(event.target.value)}
            placeholder="Informação visível somente ao gestor responsável."
            rows={2}
            className="border-[#f1cbd5] bg-white"
          />
        </div>
      )}
      {helperText && <p className="text-[11px] leading-4 text-[#8390a7]">{helperText}</p>}
    </div>
  );
}

type ObservationSummaryProps = ObservationValues & {
  legacyNote?: string | null;
  canViewPrivate?: boolean;
  className?: string;
};

export function ObservationSummary({ publicNote, privateNote, technicianNote, legacyNote, canViewPrivate = false, className = "" }: ObservationSummaryProps) {
  const visiblePublicNote = publicNote || legacyNote || "";
  const publicPreview = getObservationPreview(visiblePublicNote);
  const technicianMessage = getTechnicianMessage(technicianNote);
  const technicianPreview = getObservationPreview(technicianMessage);
  const privatePreview = canViewPrivate ? getObservationPreview(privateNote) : "";
  if (!publicPreview && !technicianPreview && !privatePreview) return null;

  return (
    <div className={`w-full min-w-0 max-w-full rounded-xl border border-[#e7ebf2] bg-[#fbfcfe] p-2 ${className}`}>
      {publicPreview && (
        <div className="flex min-w-0 items-center gap-1.5" title={visiblePublicNote || undefined}>
          <span className="inline-flex shrink-0 items-center gap-1 text-[9px] font-bold uppercase tracking-wide text-[#159a78]" aria-label="Observação pública do gestor">
            <Eye className="h-3 w-3" /> Gestor
          </span>
          <p className="min-w-0 flex-1 truncate whitespace-nowrap text-[11px] leading-4 text-[#40516d]">{publicPreview}</p>
        </div>
      )}
      {technicianPreview && (
        <div className={`${publicPreview ? "mt-1 border-t border-[#dce8f6] pt-1" : ""} flex min-w-0 items-center gap-1.5`} title={technicianMessage || undefined}>
          <span className="inline-flex shrink-0 items-center gap-1 text-[9px] font-bold uppercase tracking-wide text-[#1456d9]" aria-label="Observação do técnico">
            <span aria-hidden="true" className="h-3 w-3 rounded-full border-2 border-[#1456d9]" /> Técnico
          </span>
          <p className="min-w-0 flex-1 truncate whitespace-nowrap text-[11px] leading-4 text-[#40516d]">{technicianPreview}</p>
        </div>
      )}
      {privatePreview && (
        <div className={`${publicPreview || technicianPreview ? "mt-1 border-t border-[#f1d9df] pt-1" : ""} flex min-w-0 items-center gap-1.5`} title={privateNote || undefined}>
          <span className="inline-flex shrink-0 items-center gap-1 text-[9px] font-bold uppercase tracking-wide text-[#c64b68]" aria-label="Observação privada do gestor">
            <EyeOff className="h-3 w-3" /> Privada
          </span>
          <p className="min-w-0 flex-1 truncate whitespace-nowrap text-[11px] leading-4 text-[#40516d]">{privatePreview}</p>
        </div>
      )}
    </div>
  );
}
