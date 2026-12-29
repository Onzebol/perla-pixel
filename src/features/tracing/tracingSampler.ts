import { deltaE2000, hexToLab, rgbToLab, type BeadColor } from '../../domain/color';
import type { TracingImage } from '../../store';

/**
 * Transforma un punto en coordenadas normalizadas de placa (`worldX`, `worldY`)
 * al píxel correspondiente `(px, py)` dentro de la imagen de calco, invirtiendo
 * traslación, rotación, volteo horizontal y escala.
 */
export function worldPointToTracingImagePixel(
  worldX: number,
  worldY: number,
  image: Pick<
    TracingImage,
    | 'centerX'
    | 'centerY'
    | 'baseWorldWidth'
    | 'baseWorldHeight'
    | 'scale'
    | 'rotationDeg'
    | 'flipX'
    | 'naturalWidth'
    | 'naturalHeight'
  >,
): { readonly px: number; readonly py: number } | null {
  const drawW = image.baseWorldWidth * image.scale;
  const drawH = image.baseWorldHeight * image.scale;
  if (drawW <= 0 || drawH <= 0 || image.naturalWidth <= 0 || image.naturalHeight <= 0) {
    return null;
  }

  // Inverse translate
  const dx = worldX - image.centerX;
  const dy = worldY - image.centerY;

  // Inverse rotate (-rotationDeg)
  const rad = (-image.rotationDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  let localX = dx * cos - dy * sin;
  const localY = dx * sin + dy * cos;

  // Inverse horizontal flip
  if (image.flipX) {
    localX = -localX;
  }

  // Normalized UV in [0, 1]
  const u = localX / drawW + 0.5;
  const v = localY / drawH + 0.5;
  if (u < 0 || u > 1 || v < 0 || v > 1) {
    return null;
  }

  const px = Math.min(image.naturalWidth - 1, Math.max(0, Math.floor(u * image.naturalWidth)));
  const py = Math.min(image.naturalHeight - 1, Math.max(0, Math.floor(v * image.naturalHeight)));
  return { px, py };
}

export function findClosestBeadColorFromRgb(
  r: number,
  g: number,
  b: number,
  candidates: readonly BeadColor[],
): BeadColor | null {
  if (candidates.length === 0) return null;
  const targetLab = rgbToLab(r, g, b);
  let best = candidates[0];
  let bestDist = Infinity;

  for (const candidate of candidates) {
    const dist = deltaE2000(targetLab, hexToLab(candidate.hex));
    if (dist < bestDist) {
      bestDist = dist;
      best = candidate;
    }
  }
  return best;
}

const samplerCanvasCache = new WeakMap<HTMLImageElement, CanvasRenderingContext2D | null>();

function getSamplerContext(element: HTMLImageElement): CanvasRenderingContext2D | null {
  if (samplerCanvasCache.has(element)) {
    return samplerCanvasCache.get(element) ?? null;
  }

  const width = element.naturalWidth || element.width;
  const height = element.naturalHeight || element.height;
  if (width <= 0 || height <= 0) {
    samplerCanvasCache.set(element, null);
    return null;
  }

  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      samplerCanvasCache.set(element, null);
      return null;
    }
    ctx.drawImage(element, 0, 0, width, height);
    // Probe 1 pixel to verify canvas isn't CORS-tainted
    ctx.getImageData(0, 0, 1, 1);
    samplerCanvasCache.set(element, ctx);
    return ctx;
  } catch {
    samplerCanvasCache.set(element, null);
    return null;
  }
}

/**
 * Muestrea un parche 3×3 centrado en `(worldX, worldY)` de la imagen de calco
 * y devuelve el color perceptualmente más cercano (CIEDE2000) de `candidates`.
 */
export function sampleTracingColorAtWorldPoint(
  element: HTMLImageElement,
  image: TracingImage,
  worldX: number,
  worldY: number,
  candidates: readonly BeadColor[],
): BeadColor | null {
  const pixel = worldPointToTracingImagePixel(worldX, worldY, image);
  if (!pixel || candidates.length === 0) return null;

  const ctx = getSamplerContext(element);
  if (!ctx) return null;

  try {
    const x0 = Math.max(0, pixel.px - 1);
    const y0 = Math.max(0, pixel.py - 1);
    const w = Math.min(image.naturalWidth - x0, 3);
    const h = Math.min(image.naturalHeight - y0, 3);
    const data = ctx.getImageData(x0, y0, w, h).data;

    let rSum = 0;
    let gSum = 0;
    let bSum = 0;
    let weightSum = 0;

    for (let i = 0; i < data.length; i += 4) {
      const alpha = data[i + 3] / 255;
      if (alpha <= 0.05) continue;
      rSum += data[i] * alpha;
      gSum += data[i + 1] * alpha;
      bSum += data[i + 2] * alpha;
      weightSum += alpha;
    }

    if (weightSum <= 0) return null;
    return findClosestBeadColorFromRgb(
      rSum / weightSum,
      gSum / weightSum,
      bSum / weightSum,
      candidates,
    );
  } catch {
    return null;
  }
}
