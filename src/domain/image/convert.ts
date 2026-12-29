import type { BoardSpec, Pin } from '../boards';
import {
  deltaE2000,
  hexToLab,
  isValidHexColor,
  rgbToLab,
  type BeadColor,
  type LabColor,
} from '../color';
import type { ImageConversionOptions, ImageConversionResult, RgbaImageData } from './types';

interface PreparedColor {
  readonly color: BeadColor;
  readonly lab: LabColor;
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

interface SampledPixel {
  r: number;
  g: number;
  b: number;
  a: number;
}

interface SourceRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

function clampByte(value: number): number {
  if (value <= 0) return 0;
  if (value >= 255) return 255;
  return Math.round(value);
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clampByte(n).toString(16).padStart(2, '0').toUpperCase();
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function getLuma(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function getChroma(r: number, g: number, b: number): number {
  return Math.max(r, g, b) - Math.min(r, g, b);
}

function preparePalette(colors: readonly BeadColor[]): PreparedColor[] {
  return colors.map((color) => {
    const clean = color.hex.replace('#', '');
    const value = Number.parseInt(clean, 16);
    const r = (value >> 16) & 255;
    const g = (value >> 8) & 255;
    const b = value & 255;
    return {
      color,
      lab: hexToLab(color.hex),
      r,
      g,
      b,
    };
  });
}

function findClosestPrepared(lab: LabColor, palette: readonly PreparedColor[]): PreparedColor {
  let best = palette[0];
  let bestDist = Infinity;
  for (const entry of palette) {
    const dist = deltaE2000(lab, entry.lab);
    if (dist < bestDist) {
      bestDist = dist;
      best = entry;
    }
  }
  return best;
}

function readSourcePixel(image: RgbaImageData, px: number, py: number): SampledPixel {
  const x = clamp(px, 0, image.width - 1);
  const y = clamp(py, 0, image.height - 1);
  const idx = (y * image.width + x) * 4;
  return {
    r: image.data[idx],
    g: image.data[idx + 1],
    b: image.data[idx + 2],
    a: image.data[idx + 3],
  };
}

function sampleNearest(image: RgbaImageData, u: number, v: number): SampledPixel {
  return readSourcePixel(image, Math.floor(u), Math.floor(v));
}

function sampleArea(
  image: RgbaImageData,
  u: number,
  v: number,
  footprintW: number,
  footprintH: number,
): SampledPixel {
  const halfW = Math.max(0.5, footprintW / 2);
  const halfH = Math.max(0.5, footprintH / 2);

  const minX = clamp(Math.floor(u - halfW), 0, image.width - 1);
  const maxX = clamp(Math.max(minX, Math.ceil(u + halfW) - 1), 0, image.width - 1);
  const minY = clamp(Math.floor(v - halfH), 0, image.height - 1);
  const maxY = clamp(Math.max(minY, Math.ceil(v + halfH) - 1), 0, image.height - 1);

  const spanX = maxX - minX + 1;
  const spanY = maxY - minY + 1;
  // Cap sub-samples per pin to 8x8 for instant conversion even on 12MP photos
  const stepX = Math.max(1, Math.ceil(spanX / 8));
  const stepY = Math.max(1, Math.ceil(spanY / 8));

  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sumAlpha = 0;
  let totalAlphaWeight = 0;
  let sampleCount = 0;

  for (let y = minY; y <= maxY; y += stepY) {
    for (let x = minX; x <= maxX; x += stepX) {
      const idx = (y * image.width + x) * 4;
      const a = image.data[idx + 3];
      sumAlpha += a;
      sampleCount++;
      if (a > 0) {
        sumR += image.data[idx] * a;
        sumG += image.data[idx + 1] * a;
        sumB += image.data[idx + 2] * a;
        totalAlphaWeight += a;
      }
    }
  }

  if (sampleCount === 0 || totalAlphaWeight === 0) {
    return { r: 0, g: 0, b: 0, a: 0 };
  }

  return {
    r: sumR / totalAlphaWeight,
    g: sumG / totalAlphaWeight,
    b: sumB / totalAlphaWeight,
    a: sumAlpha / sampleCount,
  };
}

/**
 * Muestreo inteligente orientado a abalorios (dibujos, emojis, ilustraciones y sprites):
 * - Descarta bordes con poca cobertura alfa para siluetas nítidas sin halos grises.
 * - Preserva detalles pequeños de alto contraste (ojos oscuros, narices, contornos y acentos vivos)
 *   que un promedio simple diluiría en gris o blanco.
 * - En fronteras entre dos franjas de color (ej. arcoíris), elige el color del grupo dominante
 *   (medoide) en lugar de mezclarlos en un tono marrón/turbio intermedio.
 */
function sampleSmart(
  image: RgbaImageData,
  u: number,
  v: number,
  footprintW: number,
  footprintH: number,
  alphaThreshold: number,
  bgRgb: readonly [number, number, number] | null,
  bgRgbDistSq: number,
): SampledPixel {
  const halfW = Math.max(0.5, footprintW / 2);
  const halfH = Math.max(0.5, footprintH / 2);

  const minX = clamp(Math.floor(u - halfW), 0, image.width - 1);
  const maxX = clamp(Math.max(minX, Math.ceil(u + halfW) - 1), 0, image.width - 1);
  const minY = clamp(Math.floor(v - halfH), 0, image.height - 1);
  const maxY = clamp(Math.max(minY, Math.ceil(v + halfH) - 1), 0, image.height - 1);

  const spanX = maxX - minX + 1;
  const spanY = maxY - minY + 1;
  const stepX = Math.max(1, Math.ceil(spanX / 8));
  const stepY = Math.max(1, Math.ceil(spanY / 8));

  const opaque: Array<[number, number, number]> = [];
  let totalSamples = 0;

  for (let y = minY; y <= maxY; y += stepY) {
    for (let x = minX; x <= maxX; x += stepX) {
      totalSamples++;
      const idx = (y * image.width + x) * 4;
      const a = image.data[idx + 3];
      if (a >= alphaThreshold) {
        opaque.push([image.data[idx], image.data[idx + 1], image.data[idx + 2]]);
      }
    }
  }

  // Require at least 38% opaque coverage inside the pin cell for crisp silhouettes
  if (totalSamples === 0 || opaque.length / totalSamples < 0.38) {
    return { r: 0, g: 0, b: 0, a: 0 };
  }

  // Separate foreground pixels from background color when background removal is active
  let active = opaque;
  if (bgRgb) {
    const fg: Array<[number, number, number]> = [];
    for (const px of opaque) {
      const dr = px[0] - bgRgb[0];
      const dg = px[1] - bgRgb[1];
      const db = px[2] - bgRgb[2];
      if (dr * dr + dg * dg + db * db > bgRgbDistSq) {
        fg.push(px);
      }
    }
    // Keep foreground cleanly when at least 32% of the cell is subject (prevents white halo fringe)
    if (fg.length > 0 && fg.length / opaque.length >= 0.32) {
      active = fg;
    }
  }

  if (active.length === 1) {
    return { r: active[0][0], g: active[0][1], b: active[0][2], a: 255 };
  }

  let meanR = 0;
  let meanG = 0;
  let meanB = 0;
  for (const [r, g, b] of active) {
    meanR += r;
    meanG += g;
    meanB += b;
  }
  meanR /= active.length;
  meanG /= active.length;
  meanB /= active.length;
  const meanLuma = getLuma(meanR, meanG, meanB);

  // 1. Preserve crisp dark details (eyes, nostrils, thin dark outlines) covering >= 18% of the cell
  const darkFeatures: Array<[number, number, number]> = [];
  for (const px of active) {
    const luma = getLuma(px[0], px[1], px[2]);
    if (luma < 92 && meanLuma - luma >= 42) {
      darkFeatures.push(px);
    }
  }
  if (darkFeatures.length >= Math.max(1, Math.ceil(active.length * 0.18))) {
    let dr = 0;
    let dg = 0;
    let db = 0;
    for (const [r, g, b] of darkFeatures) {
      dr += r;
      dg += g;
      db += b;
    }
    return {
      r: dr / darkFeatures.length,
      g: dg / darkFeatures.length,
      b: db / darkFeatures.length,
      a: 255,
    };
  }

  // 2. Preserve vivid small accents (blush, pink nose, colored highlights) on neutral/light surfaces
  const meanChroma = getChroma(meanR, meanG, meanB);
  if (meanChroma < 45) {
    const vividFeatures: Array<[number, number, number]> = [];
    for (const px of active) {
      const chroma = getChroma(px[0], px[1], px[2]);
      const dist = Math.hypot(px[0] - meanR, px[1] - meanG, px[2] - meanB);
      if (chroma >= 55 && dist >= 48) {
        vividFeatures.push(px);
      }
    }
    if (vividFeatures.length >= Math.max(1, Math.ceil(active.length * 0.24))) {
      let vr = 0;
      let vg = 0;
      let vb = 0;
      for (const [r, g, b] of vividFeatures) {
        vr += r;
        vg += g;
        vb += b;
      }
      return {
        r: vr / vividFeatures.length,
        g: vg / vividFeatures.length,
        b: vb / vividFeatures.length,
        a: 255,
      };
    }
  }

  // 3. Dominant color cluster (prevents muddy mid-tones across sharp color stripe boundaries)
  const buckets = new Map<string, { count: number; r: number; g: number; b: number }>();
  for (const [r, g, b] of active) {
    const key = `${r >> 5},${g >> 5},${b >> 5}`;
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.count++;
      bucket.r += r;
      bucket.g += g;
      bucket.b += b;
    } else {
      buckets.set(key, { count: 1, r, g, b });
    }
  }

  let bestBucket = { count: 0, r: meanR, g: meanG, b: meanB };
  for (const bucket of buckets.values()) {
    if (bucket.count > bestBucket.count) {
      bestBucket = bucket;
    }
  }

  if (bestBucket.count > 0) {
    return {
      r: bestBucket.r / bestBucket.count,
      g: bestBucket.g / bestBucket.count,
      b: bestBucket.b / bestBucket.count,
      a: 255,
    };
  }

  return { r: meanR, g: meanG, b: meanB, a: 255 };
}

function adjustPixelColor(
  pixel: SampledPixel,
  brightness: number,
  contrast: number,
  saturation: number,
): SampledPixel {
  let { r, g, b } = pixel;

  if (brightness !== 0) {
    const delta = (brightness / 100) * 128;
    r += delta;
    g += delta;
    b += delta;
  }

  if (contrast !== 0) {
    const factor = (100 + contrast) / 100;
    r = ((r / 255 - 0.5) * factor + 0.5) * 255;
    g = ((g / 255 - 0.5) * factor + 0.5) * 255;
    b = ((b / 255 - 0.5) * factor + 0.5) * 255;
  }

  if (saturation !== 0) {
    const sat = Math.max(0, 1 + saturation / 100);
    const luma = getLuma(r, g, b);
    r = luma + (r - luma) * sat;
    g = luma + (g - luma) * sat;
    b = luma + (b - luma) * sat;
  }

  return {
    r: clamp(r, 0, 255),
    g: clamp(g, 0, 255),
    b: clamp(b, 0, 255),
    a: pixel.a,
  };
}

function detectCornerBackground(
  image: RgbaImageData,
  alphaThreshold: number,
): { hex: string; lab: LabColor; rgb: [number, number, number] } | null {
  const corners = [
    readSourcePixel(image, 0, 0),
    readSourcePixel(image, image.width - 1, 0),
    readSourcePixel(image, 0, image.height - 1),
    readSourcePixel(image, image.width - 1, image.height - 1),
  ].filter((p) => p.a >= alphaThreshold);

  if (corners.length === 0) return null;

  // Pick the corner color that agrees with the most other corners (within Delta E <= 15)
  const labs = corners.map((c) => rgbToLab(c.r, c.g, c.b));
  let bestCluster: SampledPixel[] = [corners[0]];

  for (let i = 0; i < corners.length; i++) {
    const cluster: SampledPixel[] = [];
    for (let j = 0; j < corners.length; j++) {
      if (deltaE2000(labs[i], labs[j]) <= 15) {
        cluster.push(corners[j]);
      }
    }
    if (cluster.length > bestCluster.length) {
      bestCluster = cluster;
    }
  }

  const avgR = bestCluster.reduce((s, p) => s + p.r, 0) / bestCluster.length;
  const avgG = bestCluster.reduce((s, p) => s + p.g, 0) / bestCluster.length;
  const avgB = bestCluster.reduce((s, p) => s + p.b, 0) / bestCluster.length;

  return {
    hex: rgbToHex(avgR, avgG, avgB),
    lab: rgbToLab(avgR, avgG, avgB),
    rgb: [avgR, avgG, avgB],
  };
}

/**
 * Calcula el rectángulo ajustado al sujeto principal recortando márgenes transparentes
 * o uniformes del color de fondo (resuelve sprites/emojis con mucho borde vacío).
 */
function computeSubjectBoundingRect(
  image: RgbaImageData,
  alphaThreshold: number,
  bgRgb: readonly [number, number, number] | null,
  bgTolerance: number,
): SourceRect {
  const full: SourceRect = { x: 0, y: 0, width: image.width, height: image.height };
  // Convert Delta E tolerance (0..60) to conservative Euclidean RGB radius for fast pixel scan
  const rgbRadius = Math.max(14, bgTolerance * 2.6);
  const rgbRadiusSq = rgbRadius * rgbRadius;

  // Coarse step on very large images so auto-trim takes < 2ms
  const step = Math.max(1, Math.floor(Math.max(image.width, image.height) / 256));

  let minX = image.width;
  let maxX = -1;
  let minY = image.height;
  let maxY = -1;

  for (let y = 0; y < image.height; y += step) {
    for (let x = 0; x < image.width; x += step) {
      const idx = (y * image.width + x) * 4;
      const a = image.data[idx + 3];
      if (a < alphaThreshold) continue;

      if (bgRgb) {
        const dr = image.data[idx] - bgRgb[0];
        const dg = image.data[idx + 1] - bgRgb[1];
        const db = image.data[idx + 2] - bgRgb[2];
        if (dr * dr + dg * dg + db * db <= rgbRadiusSq) continue;
      }

      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }

  if (maxX < minX || maxY < minY) {
    return full;
  }

  const pad = step;
  const x0 = Math.max(0, minX - pad);
  const y0 = Math.max(0, minY - pad);
  const x1 = Math.min(image.width - 1, maxX + pad);
  const y1 = Math.min(image.height - 1, maxY + pad);

  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  if (w < 2 || h < 2) {
    return full;
  }

  return { x: x0, y: y0, width: w, height: h };
}

function removeConnectedOuterBackground(
  board: BoardSpec,
  sampled: Map<string, SampledPixel>,
  bgLab: LabColor,
  tolerance: number,
): void {
  const expectedInteriorDegree =
    board.geometry === 'square' || (board.cols !== undefined && board.rows !== undefined) ? 4 : 6;

  const seeds: string[] = [];
  for (const pinId of sampled.keys()) {
    const pin = board.pinById.get(pinId);
    if (!pin) continue;
    const touchesOutside =
      pin.neighbors.length < expectedInteriorDegree ||
      pin.neighbors.some((nId) => !sampled.has(nId));
    if (!touchesOutside) continue;

    const px = sampled.get(pinId)!;
    if (deltaE2000(rgbToLab(px.r, px.g, px.b), bgLab) <= tolerance) {
      seeds.push(pinId);
    }
  }

  const visited = new Set<string>(seeds);
  const queue = [...seeds];
  let head = 0;

  while (head < queue.length) {
    const currentId = queue[head++];
    sampled.delete(currentId);
    const pin = board.pinById.get(currentId);
    if (!pin) continue;

    for (const neighborId of pin.neighbors) {
      if (visited.has(neighborId)) continue;
      const neighborPx = sampled.get(neighborId);
      if (!neighborPx) continue;
      if (deltaE2000(rgbToLab(neighborPx.r, neighborPx.g, neighborPx.b), bgLab) <= tolerance) {
        visited.add(neighborId);
        queue.push(neighborId);
      }
    }
  }
}

/**
 * Selección de paleta limitada ponderada por saliencia perceptual:
 * combina frecuencia (√count) con contraste CIEDE2000 respecto a los colores ya elegidos,
 * evitando perder detalles críticos pequeños (como ojos negros o narices) al limitar `maxColors`.
 */
function selectSalientColors(
  sampled: Map<string, SampledPixel>,
  palette: readonly PreparedColor[],
  maxColors: number,
): PreparedColor[] {
  if (maxColors <= 0 || palette.length <= maxColors) {
    return [...palette];
  }

  const counts = new Map<string, number>();
  for (const px of sampled.values()) {
    const match = findClosestPrepared(rgbToLab(px.r, px.g, px.b), palette);
    counts.set(match.color.id, (counts.get(match.color.id) ?? 0) + 1);
  }

  const candidates = palette
    .filter((p) => (counts.get(p.color.id) ?? 0) > 0)
    .map((entry) => ({ entry, count: counts.get(entry.color.id) ?? 0 }));

  if (candidates.length <= maxColors) {
    return candidates.map((c) => c.entry);
  }

  candidates.sort((a, b) => b.count - a.count);
  const selected: PreparedColor[] = [candidates[0].entry];
  const selectedIds = new Set<string>([candidates[0].entry.color.id]);

  while (selected.length < maxColors) {
    let bestCandidate: PreparedColor | null = null;
    let bestScore = -1;

    for (const { entry, count } of candidates) {
      if (selectedIds.has(entry.color.id)) continue;
      let minDist = Infinity;
      for (const chosen of selected) {
        const d = deltaE2000(entry.lab, chosen.lab);
        if (d < minDist) minDist = d;
      }
      // Balance sublinear coverage with squared CIEDE2000 error so small high-contrast details (e.g. eyes) survive
      const d = Math.max(1, minDist);
      const score = Math.pow(count, 0.25) * d * d;
      if (score > bestScore) {
        bestScore = score;
        bestCandidate = entry;
      }
    }

    if (!bestCandidate) break;
    selected.push(bestCandidate);
    selectedIds.add(bestCandidate.color.id);
  }

  return selected;
}

/**
 * Suaviza cuentas sueltas de ruido (sin vecinos del mismo color y rodeadas por un color
 * mayoritario cercano en CIELAB), conservando siempre ojos o puntos de alto contraste.
 */
function cleanupIsolatedSpecks(
  board: BoardSpec,
  beads: Record<string, string>,
  palette: readonly PreparedColor[],
): Record<string, string> {
  const byId = new Map(palette.map((p) => [p.color.id, p]));
  const result: Record<string, string> = { ...beads };

  for (const [pinId, colorId] of Object.entries(beads)) {
    const pin = board.pinById.get(pinId);
    if (!pin || pin.neighbors.length < 3) continue;

    let sameCount = 0;
    const neighborCounts = new Map<string, number>();
    let paintedNeighbors = 0;

    for (const nId of pin.neighbors) {
      const nColor = beads[nId];
      if (!nColor) continue;
      paintedNeighbors++;
      if (nColor === colorId) {
        sameCount++;
      } else {
        neighborCounts.set(nColor, (neighborCounts.get(nColor) ?? 0) + 1);
      }
    }

    if (sameCount > 0 || paintedNeighbors < 3) continue;

    let majorityColor = '';
    let majorityCount = 0;
    for (const [cId, cnt] of neighborCounts.entries()) {
      if (cnt > majorityCount) {
        majorityColor = cId;
        majorityCount = cnt;
      }
    }

    if (majorityCount < Math.ceil(paintedNeighbors * 0.75)) continue;

    const currentEntry = byId.get(colorId);
    const majorityEntry = byId.get(majorityColor);
    if (!currentEntry || !majorityEntry) continue;

    // Preserve intentional high-contrast details (e.g. black eye on white face: Delta E > 35)
    if (deltaE2000(currentEntry.lab, majorityEntry.lab) <= 32) {
      result[pinId] = majorityColor;
    }
  }

  return result;
}

function applyDitheredMapping(
  board: BoardSpec,
  sampled: Map<string, SampledPixel>,
  palette: readonly PreparedColor[],
  strength: number,
): Record<string, string> {
  const beads: Record<string, string> = {};
  const working = new Map<string, [number, number, number]>();

  const activePins: Pin[] = [];
  for (const [pinId, px] of sampled.entries()) {
    const pin = board.pinById.get(pinId);
    if (!pin) continue;
    activePins.push(pin);
    working.set(pinId, [px.r, px.g, px.b]);
  }

  // Reading order: top-to-bottom, left-to-right
  activePins.sort((a, b) => (Math.abs(a.y - b.y) > 0.1 ? a.y - b.y : a.x - b.x));

  const isRectangular = board.cols !== undefined && board.rows !== undefined;
  const fsOffsets: ReadonlyArray<[number, number, number]> = [
    [1, 0, 7 / 16],
    [-1, 1, 3 / 16],
    [0, 1, 5 / 16],
    [1, 1, 1 / 16],
  ];

  for (const pin of activePins) {
    const rgb = working.get(pin.id)!;
    const r = clamp(rgb[0], 0, 255);
    const g = clamp(rgb[1], 0, 255);
    const b = clamp(rgb[2], 0, 255);

    const match = findClosestPrepared(rgbToLab(r, g, b), palette);
    beads[pin.id] = match.color.id;

    const errR = (r - match.r) * strength;
    const errG = (g - match.g) * strength;
    const errB = (b - match.b) * strength;

    if (isRectangular && pin.col !== undefined && pin.row !== undefined) {
      for (const [dc, dr, weight] of fsOffsets) {
        const targetId = `${pin.col + dc},${pin.row + dr}`;
        const targetRgb = working.get(targetId);
        if (!targetRgb) continue;
        targetRgb[0] += errR * weight;
        targetRgb[1] += errG * weight;
        targetRgb[2] += errB * weight;
      }
    } else {
      const forwardNeighbors: Pin[] = [];
      for (const nId of pin.neighbors) {
        if (!working.has(nId)) continue;
        const n = board.pinById.get(nId);
        if (!n) continue;
        if (n.y > pin.y + 0.1 || (Math.abs(n.y - pin.y) <= 0.1 && n.x > pin.x)) {
          forwardNeighbors.push(n);
        }
      }
      if (forwardNeighbors.length > 0) {
        const weight = 1 / forwardNeighbors.length;
        for (const n of forwardNeighbors) {
          const targetRgb = working.get(n.id)!;
          targetRgb[0] += errR * weight;
          targetRgb[1] += errG * weight;
          targetRgb[2] += errB * weight;
        }
      }
    }
  }

  return beads;
}

/**
 * Convierte una imagen RGBA en un patrón de abalorios para cualquier `BoardSpec`
 * (cuadrada, multi-placa, hexagonal, circular o silueta) usando colorimetría CIELAB / CIEDE2000.
 */
export function convertImageToBeads(
  image: RgbaImageData,
  board: BoardSpec,
  paletteColors: readonly BeadColor[],
  options: ImageConversionOptions = {},
): ImageConversionResult {
  if (
    image.width <= 0 ||
    image.height <= 0 ||
    board.pins.length === 0 ||
    paletteColors.length === 0
  ) {
    return { beads: {}, totalBeads: 0, usedColorIds: [], detectedBackgroundHex: null };
  }

  const preserveAspectRatio = options.preserveAspectRatio ?? true;
  const cropZoom = Math.max(1, options.cropZoom ?? 1);
  const cropOffsetX = clamp(options.cropOffsetX ?? 0, -1, 1);
  const cropOffsetY = clamp(options.cropOffsetY ?? 0, -1, 1);
  const samplingMode = options.samplingMode ?? 'area';
  const autoTrim = options.autoTrim ?? false;
  const cleanupIsolated = options.cleanupIsolated ?? false;
  const brightness = clamp(options.brightness ?? 0, -100, 100);
  const contrast = clamp(options.contrast ?? 0, -100, 100);
  const saturation = clamp(options.saturation ?? 0, -100, 100);
  const backgroundMode = options.backgroundMode ?? 'alpha';
  const backgroundTolerance = clamp(options.backgroundTolerance ?? 18, 0, 60);
  const alphaThreshold = clamp(options.alphaThreshold ?? 128, 1, 255);
  const maxColors = Math.max(0, Math.round(options.maxColors ?? 0));
  const ditheringStrength = clamp(options.ditheringStrength ?? 0, 0, 1);

  // Pre-detect background color when needed (used by auto-trim, smart sampling, and bg removal)
  let detectedBackgroundHex: string | null = null;
  let bgLab: LabColor | null = null;
  let bgRgb: [number, number, number] | null = null;

  if (backgroundMode === 'auto-corners') {
    const detected = detectCornerBackground(image, alphaThreshold);
    if (detected) {
      detectedBackgroundHex = detected.hex;
      bgLab = detected.lab;
      bgRgb = detected.rgb;
    }
  } else if (
    backgroundMode === 'color' &&
    options.backgroundColorHex &&
    isValidHexColor(options.backgroundColorHex)
  ) {
    const clean = options.backgroundColorHex.replace('#', '');
    const value = Number.parseInt(clean, 16);
    bgRgb = [(value >> 16) & 255, (value >> 8) & 255, value & 255];
    bgLab = hexToLab(options.backgroundColorHex);
    detectedBackgroundHex = options.backgroundColorHex.toUpperCase();
  }

  // Optional auto-trim of empty transparent/background margins
  const subjectRect: SourceRect = autoTrim
    ? computeSubjectBoundingRect(image, alphaThreshold, bgRgb, backgroundTolerance)
    : { x: 0, y: 0, width: image.width, height: image.height };

  // Target bounding box in normalized bead units, centered on the board
  const maxRegionW = clamp(options.targetWidth ?? board.bounds.width, 1, board.bounds.width);
  const maxRegionH = clamp(options.targetHeight ?? board.bounds.height, 1, board.bounds.height);

  let regionW = maxRegionW;
  let regionH = maxRegionH;
  const imgAspect = subjectRect.width / subjectRect.height;
  if (preserveAspectRatio) {
    const regionAspect = maxRegionW / maxRegionH;
    if (imgAspect > regionAspect) {
      regionW = maxRegionW;
      regionH = Math.max(1, maxRegionW / imgAspect);
    } else {
      regionH = maxRegionH;
      regionW = Math.max(1, maxRegionH * imgAspect);
    }
  }

  const regionMinX = board.bounds.centerX - regionW / 2;
  const regionMinY = board.bounds.centerY - regionH / 2;

  // Source crop window inside the subject rect
  const srcViewW = subjectRect.width / cropZoom;
  const srcViewH = subjectRect.height / cropZoom;
  const maxShiftX = (subjectRect.width - srcViewW) / 2;
  const maxShiftY = (subjectRect.height - srcViewH) / 2;
  const srcOriginX = subjectRect.x + (subjectRect.width - srcViewW) / 2 + cropOffsetX * maxShiftX;
  const srcOriginY = subjectRect.y + (subjectRect.height - srcViewH) / 2 + cropOffsetY * maxShiftY;

  const footprintW = srcViewW / regionW;
  const footprintH = srcViewH / regionH;
  const bgRgbDistSq = Math.pow(Math.max(14, backgroundTolerance * 2.4), 2);

  // Stage 1 & 2: Sample each pin inside target region + apply brightness/contrast/saturation
  const sampled = new Map<string, SampledPixel>();
  for (const pin of board.pins) {
    const normX = (pin.x - regionMinX) / regionW;
    const normY = (pin.y - regionMinY) / regionH;
    if (normX < 0 || normX > 1 || normY < 0 || normY > 1) {
      continue;
    }

    const u = srcOriginX + normX * srcViewW;
    const v = srcOriginY + normY * srcViewH;

    const raw =
      samplingMode === 'nearest'
        ? sampleNearest(image, u, v)
        : samplingMode === 'smart'
          ? sampleSmart(image, u, v, footprintW, footprintH, alphaThreshold, bgRgb, bgRgbDistSq)
          : sampleArea(image, u, v, footprintW, footprintH);

    if (raw.a < alphaThreshold) {
      continue;
    }

    sampled.set(pin.id, adjustPixelColor(raw, brightness, contrast, saturation));
  }

  // Stage 3: Optional background removal
  if (backgroundMode === 'auto-corners' && bgLab) {
    removeConnectedOuterBackground(board, sampled, bgLab, backgroundTolerance);
  } else if (backgroundMode === 'color' && bgLab) {
    for (const [pinId, px] of Array.from(sampled.entries())) {
      if (deltaE2000(rgbToLab(px.r, px.g, px.b), bgLab) <= backgroundTolerance) {
        sampled.delete(pinId);
      }
    }
  }

  if (sampled.size === 0) {
    return { beads: {}, totalBeads: 0, usedColorIds: [], detectedBackgroundHex };
  }

  // Stage 4: Prepare palette & optional salience-aware max-color reduction
  const preparedFull = preparePalette(paletteColors);
  const activePalette =
    maxColors > 0 ? selectSalientColors(sampled, preparedFull, maxColors) : preparedFull;

  // Stage 5: Map to beads (direct CIEDE2000 or Floyd-Steinberg dithered)
  let beads: Record<string, string>;
  if (ditheringStrength > 0) {
    beads = applyDitheredMapping(board, sampled, activePalette, ditheringStrength);
  } else {
    beads = {};
    for (const [pinId, px] of sampled.entries()) {
      const match = findClosestPrepared(rgbToLab(px.r, px.g, px.b), activePalette);
      beads[pinId] = match.color.id;
    }
  }

  // Stage 6: Optional low-contrast isolated noise cleanup
  if (cleanupIsolated) {
    beads = cleanupIsolatedSpecks(board, beads, activePalette);
  }

  const usedSet = new Set(Object.values(beads));
  return {
    beads,
    totalBeads: Object.keys(beads).length,
    usedColorIds: Array.from(usedSet),
    detectedBackgroundHex,
  };
}
