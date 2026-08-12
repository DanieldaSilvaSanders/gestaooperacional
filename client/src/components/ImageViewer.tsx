import React, { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, X, ExternalLink } from "lucide-react";

interface ImageViewerProps {
  src: string | null;
  images?: string[];
  currentIndex?: number;
  onClose: () => void;
  onNavigate?: (index: number) => void;
}

export function ImageViewer({ src, images = [], currentIndex = 0, onClose, onNavigate }: ImageViewerProps) {
  const [activeIdx, setActiveIdx] = useState(currentIndex);

  useEffect(() => {
    setActiveIdx(currentIndex);
  }, [currentIndex]);

  const list = images.length > 0 ? images : src ? [src] : [];
  const currentSrc = list[activeIdx] || src;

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
      className="fixed inset-0 z-50 bg-black/95 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative max-w-7xl max-h-[92vh] w-full flex flex-col items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="absolute -top-14 left-0 right-0 flex items-center justify-between px-2 text-white">
          <div className="text-sm font-medium bg-white/10 px-3 py-1 rounded-full backdrop-blur">
            {list.length > 1 ? `Foto ${activeIdx + 1} de ${list.length}` : "Visualização de Imagem"}
          </div>
          <div className="flex items-center gap-3">
            <a
              href={currentSrc}
              target="_blank"
              rel="noopener noreferrer"
              className="bg-white/20 hover:bg-white/30 text-white text-xs font-semibold px-3.5 py-2 rounded-lg transition flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Abrir original
            </a>
            <button
              onClick={onClose}
              className="bg-white/20 hover:bg-white/30 text-white font-bold p-2 rounded-lg transition text-xs flex items-center justify-center"
              title="Fechar (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Navigation Arrows */}
        {list.length > 1 && (
          <>
            <button
              onClick={handlePrev}
              className="absolute left-2 md:-left-12 top-1/2 -translate-y-1/2 bg-white/10 hover:bg-white/25 text-white p-3 rounded-full backdrop-blur transition z-10 shadow-lg"
              title="Foto anterior (Seta esquerda)"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
            <button
              onClick={handleNext}
              className="absolute right-2 md:-right-12 top-1/2 -translate-y-1/2 bg-white/10 hover:bg-white/25 text-white p-3 rounded-full backdrop-blur transition z-10 shadow-lg"
              title="Próxima foto (Seta direita)"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          </>
        )}

        {/* Image Display */}
        <div className="relative flex items-center justify-center w-full h-[82vh]">
          <img
            src={currentSrc}
            alt={`Visualização ${activeIdx + 1}`}
            className="max-w-full max-h-full object-contain rounded-xl shadow-2xl border border-white/10 select-none"
          />
        </div>

        {/* Thumbnail Bar if multiple */}
        {list.length > 1 && (
          <div className="flex items-center gap-2 mt-4 overflow-x-auto max-w-full p-2 bg-black/40 rounded-xl backdrop-blur">
            {list.map((url, idx) => (
              <button
                key={idx}
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveIdx(idx);
                  onNavigate?.(idx);
                }}
                className={`relative w-12 h-12 rounded-lg overflow-hidden border-2 transition flex-shrink-0 ${
                  idx === activeIdx ? "border-primary scale-105" : "border-transparent opacity-60 hover:opacity-100"
                }`}
              >
                <img src={url} alt={`Miniatura ${idx + 1}`} className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
