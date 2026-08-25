import { ImageViewer } from "@/components/ImageViewer";
import { useState } from "react";

export interface StockRequestEvidenceData {
  description?: string | null;
  photos?: string[] | null;
  responseNote?: string | null;
  technicianName?: string | null;
  createdAt?: string | Date | null;
}

function normalizePhotoUrl(value: string | null | undefined) {
  if (!value) return "";
  const url = value.trim();
  if (url.startsWith("http://") || url.startsWith("https://") || url.startsWith("data:")) return url;
  if (url.startsWith("/manus-storage/")) return url;
  if (url.startsWith("manus-storage/")) return `/${url}`;
  if (url.startsWith("storage/")) return `/${url}`;
  return `/manus-storage/${url.replace(/^\/+/, "")}`;
}

export function StockRequestEvidence({ request }: { request?: StockRequestEvidenceData | null }) {
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  if (!request) return null;

  const photos = (request.photos ?? [])
    .map(normalizePhotoUrl)
    .filter((url): url is string => Boolean(url));
  const description = request.description?.trim();
  const responseNote = request.responseNote?.trim();
  if (!description && !responseNote && photos.length === 0) return null;

  return (
    <div className="mt-3 space-y-2 rounded-xl border border-[#e7ebf2] bg-[#f8fafd] p-3">
      {(description || responseNote) && (
        <div className="space-y-1.5">
          {responseNote && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#159a78]">Observação do gestor</p>
              <p className="mt-1 whitespace-pre-wrap break-words text-[11px] leading-5 text-[#60708d]">{responseNote}</p>
            </div>
          )}
          {description && (
            <div className={responseNote ? "border-t border-[#dce8f6] pt-1.5" : ""}>
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#1456d9]">Observação do técnico</p>
              <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-5 text-[#42526e]">{description}</p>
            </div>
          )}
        </div>
      )}
      {photos.length > 0 && (
        <div>
          <p className="mb-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#8390a7]">Fotos anexadas ({photos.length})</p>
          <div className="flex flex-wrap gap-2">
            {photos.map((photo, index) => (
              <button
                key={`${photo}-${index}`}
                type="button"
                onClick={() => setViewerIndex(index)}
                className="group h-16 w-16 overflow-hidden rounded-lg border border-[#dfe6f2] bg-white sm:h-20 sm:w-20"
                aria-label={`Abrir foto da solicitação ${index + 1}`}
              >
                <img
                  src={photo}
                  alt={`Foto da solicitação ${index + 1}`}
                  className="h-full w-full object-cover transition duration-200 group-hover:scale-105"
                  loading="lazy"
                  decoding="async"
                  width={80}
                  height={80}
                  referrerPolicy="no-referrer"
                />
              </button>
            ))}
          </div>
        </div>
      )}
      {viewerIndex !== null && photos[viewerIndex] && (
        <ImageViewer
          src={photos[viewerIndex]}
          images={photos}
          currentIndex={viewerIndex}
          onNavigate={setViewerIndex}
          onClose={() => setViewerIndex(null)}
        />
      )}
    </div>
  );
}
