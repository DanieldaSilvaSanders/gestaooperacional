import { useState, useEffect } from "react";
import { ChevronLeft, ChevronRight, X, ExternalLink, Download } from "lucide-react";
import { getImageFileName } from "@/lib/imageUtils";

interface ImageViewerProps {
  src: string | null;
  images?: string[];
  fileNames?: string[];
  captions?: string[];
  currentIndex?: number;
  onClose: () => void;
  onNavigate?: (index: number) => void;
}

export function ImageViewer({ src, images = [], fileNames = [], captions = [], currentIndex = 0, onClose, onNavigate }: ImageViewerProps) {
  const [activeIdx, setActiveIdx] = useState(currentIndex);

  useEffect(() => {
    setActiveIdx(currentIndex);
  }, [currentIndex]);

  const list = images.length > 0 ? images : src ? [src] : [];
  const currentSrc = list[activeIdx] || src;
  const currentCaption = captions[activeIdx] || "";
  const currentFileName = fileNames[activeIdx] || getImageFileName(currentSrc, activeIdx);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && list.length > 1) {
        const next = (activeIdx - 1 + list.length) % list.length;
        setActiveIdx(next);
        onNavigate?.(next);
      }
      if (e.key === "ArrowRight" && list.length > 1) {
        const next = (activeIdx + 1) % list.length;
        setActiveIdx(next);
        onNavigate?.(next);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, activeIdx, list.length, onNavigate]);

  const [imgError, setImgError] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [failedThumbnailIndexes, setFailedThumbnailIndexes] = useState<Set<number>>(new Set());

  useEffect(() => {
    setImgError(false);
    setIsLoading(true);
  }, [currentSrc]);

  useEffect(() => {
    setFailedThumbnailIndexes(new Set());
  }, [list.join("|")]);

  if (!currentSrc) return null;

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (list.length <= 1) return;
    const next = (activeIdx - 1 + list.length) % list.length;
    setActiveIdx(next);
    onNavigate?.(next);
  };

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (list.length <= 1) return;
    const next = (activeIdx + 1) % list.length;
    setActiveIdx(next);
    onNavigate?.(next);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex flex-col items-center justify-center p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      {/* Top bar with counter, original link & close */}
      <div className="absolute top-4 left-4 right-4 flex items-center justify-between text-white px-4 z-10" onClick={(e) => e.stopPropagation()}>
        <div className="text-sm font-medium bg-white/10 px-3 py-1 rounded-full backdrop-blur">
          {list.length > 1 ? `Foto ${activeIdx + 1} de ${list.length}` : "Visualização de Imagem"}
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={async (e) => {
              e.stopPropagation();
              try {
                const response = await fetch(currentSrc);
                const blob = await response.blob();
                const blobUrl = window.URL.createObjectURL(blob);
                const link = document.createElement("a");
                link.href = blobUrl;
                link.download = `foto_${activeIdx + 1}_${Date.now()}.png`;
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                window.URL.revokeObjectURL(blobUrl);
              } catch {
                // Fallback direct link
                const link = document.createElement("a");
                link.href = currentSrc;
                link.download = `foto_${activeIdx + 1}.png`;
                link.target = "_blank";
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
              }
            }}
            className="flex items-center gap-1.5 text-xs bg-blue-600 hover:bg-blue-500 px-3 py-1.5 rounded-lg transition text-white font-medium shadow cursor-pointer"
            title="Baixar foto"
          >
            <Download className="w-3.5 h-3.5" />
            Baixar
          </button>
          <a
            href={currentSrc}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-xs bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-lg transition"
            title="Abrir original em nova aba"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Original
          </a>
          <button
            onClick={onClose}
            className="p-2 rounded-full bg-white/10 hover:bg-white/25 text-white transition"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Image container */}
      <div className="relative max-w-5xl max-h-[75vh] flex items-center justify-center my-auto min-h-[200px]" onClick={(e) => e.stopPropagation()}>
        {list.length > 1 && (
          <button
            onClick={handlePrev}
            className="absolute -left-12 md:-left-16 top-1/2 -translate-y-1/2 p-3 rounded-full bg-white/10 hover:bg-white/30 text-white transition z-10"
            aria-label="Foto anterior"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        {isLoading && !imgError && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="w-8 h-8 rounded-full border-4 border-white/20 border-t-blue-500 animate-spin" />
          </div>
        )}

        {imgError ? (
          <div className="max-w-sm rounded-xl bg-white/10 p-8 text-center text-white">
            <p className="mb-2 text-sm font-semibold">Não foi possível carregar a imagem em tela cheia.</p>
            <p className="mb-3 break-words text-xs font-medium text-white/80" title={currentFileName}>{currentFileName}</p>
            <a href={currentSrc} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-400 underline">
              Abrir arquivo original em nova aba
            </a>
          </div>
        ) : (
          <img
            src={currentSrc}
            alt="Visualização em tela cheia"
            className="max-h-[72vh] max-w-full object-contain rounded-lg shadow-2xl border border-white/10"
            loading="eager"
            decoding="async"
            onLoad={() => setIsLoading(false)}
            onError={() => {
              setIsLoading(false);
              setImgError(true);
            }}
          />
        )}

        {list.length > 1 && (
          <button
            onClick={handleNext}
            className="absolute -right-12 md:-right-16 top-1/2 -translate-y-1/2 p-3 rounded-full bg-white/10 hover:bg-white/30 text-white transition z-10"
            aria-label="Próxima foto"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}
      </div>

      {/* Caption banner at bottom */}
      {currentCaption && (
        <div className="mt-4 max-w-xl text-center bg-black/60 border border-white/15 px-4 py-2.5 rounded-xl text-white/90 text-sm backdrop-blur" onClick={(e) => e.stopPropagation()}>
          <p className="font-medium text-xs text-blue-400 mb-0.5">Legenda:</p>
          <p>{currentCaption}</p>
        </div>
      )}

      {/* Thumbnail Bar if multiple */}
      {list.length > 1 && (
        <div className="mt-4 flex items-center gap-2 max-w-full overflow-x-auto p-2 bg-white/5 rounded-xl backdrop-blur" onClick={(e) => e.stopPropagation()}>
          {list.map((imgUrl, idx) => (
            <button
              key={idx}
              onClick={() => {
                setActiveIdx(idx);
                onNavigate?.(idx);
              }}
              className={`relative w-12 h-12 rounded-lg overflow-hidden border-2 transition ${
                idx === activeIdx ? "border-blue-500 scale-105" : "border-transparent opacity-60 hover:opacity-100"
              }`}
            >
              {failedThumbnailIndexes.has(idx) ? (
                <span className="flex h-full w-full items-center justify-center p-1 text-center text-[8px] font-semibold leading-3 text-white/90" title={fileNames[idx] || getImageFileName(imgUrl, idx)}>{fileNames[idx] || getImageFileName(imgUrl, idx)}</span>
              ) : (
                <img src={imgUrl} alt={fileNames[idx] || `Miniatura ${idx + 1}`} className="h-full w-full object-cover" loading="lazy" decoding="async" width={48} height={48} onError={() => setFailedThumbnailIndexes((current) => new Set(current).add(idx))} />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
