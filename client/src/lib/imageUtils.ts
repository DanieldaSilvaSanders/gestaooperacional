/**
 * Utilitário para compactação de imagens no cliente (Canvas resizing/compression)
 * e suporte a upload múltiplo com suporte a drag and drop.
 */

export interface CompressedImageResult {
  file: File;
  previewUrl: string;
}

const IMAGE_EXTENSIONS = ["jpg", "jpeg", "png", "webp", "gif", "heic", "heif", "bmp", "tiff", "avif"] as const;

export function detectImageMimeType(file: Pick<File, "type" | "name">): string | null {
  const mimeType = file.type.trim().toLowerCase();
  if (mimeType === "image/jpg") return "image/jpeg";
  if (mimeType.startsWith("image/")) return mimeType;

  const extension = file.name.toLowerCase().split(".").pop() || "";
  if (extension === "jpg" || extension === "jpeg") return "image/jpeg";
  if (extension === "png") return "image/png";
  if (extension === "webp") return "image/webp";
  if (extension === "gif") return "image/gif";
  if (extension === "heic") return "image/heic";
  if (extension === "heif") return "image/heif";
  if (extension === "bmp") return "image/bmp";
  if (extension === "tiff") return "image/tiff";
  if (extension === "avif") return "image/avif";
  return null;
}

export const IMAGE_FILE_ACCEPT = IMAGE_EXTENSIONS.map((extension) => `.${extension}`).join(",");

/**
 * Obtém um nome legível para um anexo mesmo quando o backend só persiste a URL.
 * Os caminhos do armazenamento podem conter timestamp, pastas, query string ou caracteres codificados.
 */
export function getImageFileName(value: string | null | undefined, fallbackIndex = 0): string {
  const fallback = `foto_anexada_${fallbackIndex + 1}.jpg`;
  if (!value) return fallback;

  const decodeSegment = (segment: string | undefined) => {
    if (!segment) return "";
    try {
      return decodeURIComponent(segment).trim();
    } catch {
      return segment.trim();
    }
  };

  try {
    const rawUrl = value.trim();
    if (!rawUrl || rawUrl.startsWith("data:")) return fallback;
    const parsed = new URL(rawUrl, "https://storage.local");
    const decoded = decodeSegment(parsed.pathname.split("/").filter(Boolean).pop());
    return decoded.replace(/^\d{12,}-/, "") || fallback;
  } catch {
    const withoutQuery = value.split(/[?#]/, 1)[0];
    const decoded = decodeSegment(withoutQuery.split("/").filter(Boolean).pop());
    return decoded.replace(/^\d{12,}-/, "") || fallback;
  }
}

/**
 * Comprime uma imagem File redimensionando para maxDimension e convertendo para JPEG/WebP com qualidade ajustada.
 */
export async function compressImage(file: File, maxDimension = 1600, quality = 0.85): Promise<File> {
  const detectedMimeType = detectImageMimeType(file);
  // GIF animado e SVG devem preservar o formato original.
  if (file.type === "image/svg+xml" || detectedMimeType === "image/gif") {
    return file;
  }
  if (!detectedMimeType) {
    return file;
  }

  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > maxDimension || height > maxDimension) {
          if (width > height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(file);
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);

        // Se for PNG ou terminar com .png, exportar como PNG; caso contrário, JPEG otimizado
        const isPng = detectedMimeType === "image/png";
        const outputType = isPng ? "image/png" : "image/jpeg";
        const outputQuality = outputType === "image/jpeg" ? quality : undefined;

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file);
              return;
            }
            const ext = outputType === "image/png" ? ".png" : ".jpg";
            let finalName = file.name;
            if (!finalName.toLowerCase().endsWith(ext)) {
              finalName = finalName.replace(/\.[^/.]+$/, "") + ext;
            }
            const compressedFile = new File([blob], finalName, {
              type: outputType,
              lastModified: Date.now(),
            });
            resolve(compressedFile);
          },
          outputType,
          outputQuality
        );
      };
      img.onerror = () => resolve(file);
      img.src = e.target?.result as string;
    };
    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
}

/**
 * Processa os arquivos um por vez para evitar vários Canvas/FileReader pesados disputando
 * a thread principal ao mesmo tempo. A pausa entre arquivos devolve o controle ao navegador,
 * mantendo rolagem e toques responsivos em celulares.
 */
export async function processFilesForUpload(files: FileList | File[]): Promise<File[]> {
  const fileArray = Array.from(files).filter((file) => Boolean(detectImageMimeType(file)));
  const compressedFiles: File[] = [];

  for (const file of fileArray) {
    compressedFiles.push(await compressImage(file));
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }

  return compressedFiles;
}
