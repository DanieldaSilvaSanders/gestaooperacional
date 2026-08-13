/**
 * Utilitário para compactação de imagens no cliente (Canvas resizing/compression)
 * e suporte a upload múltiplo com suporte a drag and drop.
 */

export interface CompressedImageResult {
  file: File;
  previewUrl: string;
}

/**
 * Comprime uma imagem File redimensionando para maxDimension e convertendo para JPEG/WebP com qualidade ajustada.
 */
export async function compressImage(file: File, maxDimension = 1600, quality = 0.85): Promise<File> {
  // Se for GIF animado/SVG, retorna original
  if (file.type === "image/svg+xml" || file.type === "image/gif") {
    return file;
  }
  if (!file.type.startsWith("image/")) {
    const ext = file.name.toLowerCase().split('.').pop();
    if (!["jpg", "jpeg", "png", "webp", "heic", "heif", "bmp", "tiff", "avif"].includes(ext || "")) {
      return file;
    }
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
        const isPng = file.type === "image/png" || file.name.toLowerCase().endsWith(".png");
        const outputType = isPng ? "image/png" : "image/jpeg";
        const outputQuality = outputType === "image/jpeg" ? quality : undefined;

        canvas.toBlob(
          (blob) => {
            if (!blob) {
              resolve(file);
              return;
            }
            // Se o arquivo compactado for maior que o original (raro), mantém o original
            if (blob.size >= file.size && outputType === file.type) {
              resolve(file);
              return;
            }
            const compressedFile = new File([blob], file.name.replace(/\.[^/.]+$/, outputType === "image/png" ? ".png" : ".jpg"), {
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
 * Processa uma lista de arquivos File: compacta cada um em paralelo e retorna os arquivos prontos.
 */
export async function processFilesForUpload(files: FileList | File[]): Promise<File[]> {
  const fileArray = Array.from(files).filter((f) => {
    if (f.type.startsWith("image/")) return true;
    const ext = f.name.toLowerCase().split('.').pop();
    return ["jpg", "jpeg", "png", "webp", "gif", "heic", "heif", "bmp", "tiff", "avif"].includes(ext || "");
  });
  const compressedPromises = fileArray.map((file) => compressImage(file));
  return Promise.all(compressedPromises);
}
