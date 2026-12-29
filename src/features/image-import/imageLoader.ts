import type { RgbaImageData } from '../../domain/image';

export interface LoadedImage {
  readonly fileName: string;
  readonly naturalWidth: number;
  readonly naturalHeight: number;
  readonly previewUrl: string;
  readonly rgba: RgbaImageData;
}

const ACCEPTED_MIME_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

export function isSupportedImageFile(file: File): boolean {
  if (ACCEPTED_MIME_TYPES.has(file.type)) return true;
  return /\.(png|jpe?g|webp|gif)$/i.test(file.name);
}

/**
 * Decodifica una imagen local 100 % en el navegador y la escala si supera `maxSide`
 * para que todos los deslizadores de conversión funcionen al instante en tiempo real.
 */
export async function loadImageFile(file: File, maxSide = 768): Promise<LoadedImage> {
  if (!isSupportedImageFile(file)) {
    throw new Error('Formato no compatible. Usa PNG, JPG, WebP o GIF.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
      el.src = objectUrl;
    });

    const naturalWidth = img.naturalWidth || img.width;
    const naturalHeight = img.naturalHeight || img.height;
    if (naturalWidth <= 0 || naturalHeight <= 0) {
      throw new Error('La imagen parece estar vacía.');
    }

    const scale = Math.min(1, maxSide / Math.max(naturalWidth, naturalHeight));
    const width = Math.max(1, Math.round(naturalWidth * scale));
    const height = Math.max(1, Math.round(naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      throw new Error('El navegador no pudo preparar el lienzo de procesado.');
    }

    ctx.drawImage(img, 0, 0, width, height);
    const imageData = ctx.getImageData(0, 0, width, height);
    const previewUrl = canvas.toDataURL('image/png');

    return {
      fileName: file.name,
      naturalWidth,
      naturalHeight,
      previewUrl,
      rgba: {
        width,
        height,
        data: imageData.data,
      },
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
