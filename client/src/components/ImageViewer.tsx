import React, { useEffect } from "react";

interface ImageViewerProps {
  src: string | null;
  onClose: () => void;
}

export function ImageViewer({ src, onClose }: ImageViewerProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  if (!src) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="relative max-w-6xl max-h-[92vh] w-full flex flex-col items-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute -top-12 right-0 flex items-center gap-3">
          <a
            href={src}
            target="_blank"
            rel="noopener noreferrer"
            className="bg-white/20 hover:bg-white/30 text-white text-xs font-semibold px-3 py-1.5 rounded-lg transition"
          >
            Abrir original ↗
          </a>
          <button
            onClick={onClose}
            className="bg-white/20 hover:bg-white/30 text-white font-bold px-3 py-1.5 rounded-lg transition text-xs"
            title="Fechar"
          >
            ✕ Fechar
          </button>
        </div>
        <img
          src={src}
          alt="Visualização em tela cheia"
          className="max-w-full max-h-[85vh] object-contain rounded-xl shadow-2xl border border-white/10"
        />
      </div>
    </div>
  );
}
