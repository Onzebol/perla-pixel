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
  const maxX = clamp(Math.floor(u + halfW), 0, image.width - 1);
  const minY = clamp(Math.floor(v - halfH), 0, image.height - 1);
  const maxY = clamp(Math.floor(v + halfH), 0, image.height - 1);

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
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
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
): { hex: string; lab: LabColor } | null {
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
  };
}

function removeConnectedOuterBackground(
  board: BoardSpec,
  sampled: Map<string, SampledPixel>,
  bgLab: LabColor,
  tolerance: number,
): void {
  // Boundary pins are pins inside `sampled` that either touch an unsampled/empty neighbor
  // or sit on the physical outer border of the board (degree < expected max).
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

function selectTopColors(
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

  if (counts.size <= maxColors) {
    return palette.filter((p) => counts.has(p.color.id));
  }

  const topIds = new Set(
    Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, maxColors)
      .map(([id]) => id),
  );

  return palette.filter((p) => topIds.has(p.color.id));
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
      // Generalized error diffusion onto forward neighbors for hex/circle/star boards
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
  const brightness = clamp(options.brightness ?? 0, -100, 100);
  const contrast = clamp(options.contrast ?? 0, -100, 100);
  const saturation = clamp(options.saturation ?? 0, -100, 100);
  const backgroundMode = options.backgroundMode ?? 'alpha';
  const backgroundTolerance = clamp(options.backgroundTolerance ?? 18, 0, 60);
  const alphaThreshold = clamp(options.alphaThreshold ?? 128, 1, 255);
  const maxColors = Math.max(0, Math.round(options.maxColors ?? 0));
  const ditheringStrength = clamp(options.ditheringStrength ?? 0, 0, 1);

  // Target bounding box in normalized bead units, centered on the board
  const maxRegionW = clamp(options.targetWidth ?? board.bounds.width, 1, board.bounds.width);
  const maxRegionH = clamp(options.targetHeight ?? board.bounds.height, 1, board.bounds.height);

  let regionW = maxRegionW;
  let regionH = maxRegionH;
  const imgAspect = image.width / image.height;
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

  // Source crop window in source pixel coordinates
  const srcViewW = image.width / cropZoom;
  const srcViewH = image.height / cropZoom;
  const maxShiftX = (image.width - srcViewW) / 2;
  const maxShiftY = (image.height - srcViewH) / 2;
  const srcOriginX = (image.width - srcViewW) / 2 + cropOffsetX * maxShiftX;
  const srcOriginY = (image.height - srcViewH) / 2 + cropOffsetY * maxShiftY;

  const footprintW = srcViewW / regionW;
  const footprintH = srcViewH / regionH;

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
        : sampleArea(image, u, v, footprintW, footprintH);

    if (raw.a < alphaThreshold) {
      continue;
    }

    sampled.set(pin.id, adjustPixelColor(raw, brightness, contrast, saturation));
  }

  // Stage 3: Optional background removal
  let detectedBackgroundHex: string | null = null;
  if (backgroundMode === 'auto-corners') {
    const detected = detectCornerBackground(image, alphaThreshold);
    if (detected) {
      detectedBackgroundHex = detected.hex;
      removeConnectedOuterBackground(board, sampled, detected.lab, backgroundTolerance);
    }
  } else if (
    backgroundMode === 'color' &&
    options.backgroundColorHex &&
    isValidHexColor(options.backgroundColorHex)
  ) {
    const bgLab = hexToLab(options.backgroundColorHex);
    detectedBackgroundHex = options.backgroundColorHex.toUpperCase();
    for (const [pinId, px] of Array.from(sampled.entries())) {
      if (deltaE2000(rgbToLab(px.r, px.g, px.b), bgLab) <= backgroundTolerance) {
        sampled.delete(pinId);
      }
    }
  }

  if (sampled.size === 0) {
    return { beads: {}, totalBeads: 0, usedColorIds: [], detectedBackgroundHex };
  }

  // Stage 4: Prepare palette & optional max-color reduction
  const preparedFull = preparePalette(paletteColors);
  const activePalette =
    maxColors > 0 ? selectTopColors(sampled, preparedFull, maxColors) : preparedFull;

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

  const usedSet = new Set(Object.values(beads));
  return {
    beads,
    totalBeads: Object.keys(beads).length,
    usedColorIds: Array.from(usedSet),
    detectedBackgroundHex,
  };
}
