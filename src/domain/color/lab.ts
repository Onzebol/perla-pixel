import { parseHexRgb } from './basicPalette';
import type { BeadColor } from './types';

export interface LabColor {
  readonly L: number;
  readonly a: number;
  readonly b: number;
}

function srgbChannelToLinear(channel255: number): number {
  const c = channel255 / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function xyzPivot(t: number): number {
  const epsilon = 216 / 24389;
  const kappa = 24389 / 27;
  return t > epsilon ? Math.cbrt(t) : (kappa * t + 16) / 116;
}

/**
 * Convierte un RGB (0..255) en espacio sRGB al espacio perceptual CIELAB (iluminante D65).
 */
export function rgbToLab(r: number, g: number, b: number): LabColor {
  const lr = srgbChannelToLinear(r);
  const lg = srgbChannelToLinear(g);
  const lb = srgbChannelToLinear(b);

  // sRGB -> CIE XYZ (D65)
  const x = (0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb) / 0.95047;
  const y = (0.2126729 * lr + 0.7151522 * lg + 0.072175 * lb) / 1.0;
  const z = (0.0193339 * lr + 0.119192 * lg + 0.9503041 * lb) / 1.08883;

  const fx = xyzPivot(x);
  const fy = xyzPivot(y);
  const fz = xyzPivot(z);

  return {
    L: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

export function hexToLab(hex: string): LabColor {
  const [r, g, b] = parseHexRgb(hex);
  return rgbToLab(r, g, b);
}

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const POW_25_7 = Math.pow(25, 7);

/**
 * Distancia perceptual CIEDE2000 (Delta E 2000) entre dos colores en CIELAB.
 */
export function deltaE2000(c1: LabColor, c2: LabColor): number {
  const avgL = (c1.L + c2.L) / 2;
  const C1 = Math.hypot(c1.a, c1.b);
  const C2 = Math.hypot(c2.a, c2.b);
  const avgC = (C1 + C2) / 2;

  const avgC7 = Math.pow(avgC, 7);
  const G = 0.5 * (1 - Math.sqrt(avgC7 / (avgC7 + POW_25_7)));

  const a1p = c1.a * (1 + G);
  const a2p = c2.a * (1 + G);
  const C1p = Math.hypot(a1p, c1.b);
  const C2p = Math.hypot(a2p, c2.b);
  const avgCp = (C1p + C2p) / 2;

  const h1p = C1p === 0 ? 0 : (Math.atan2(c1.b, a1p) * RAD_TO_DEG + 360) % 360;
  const h2p = C2p === 0 ? 0 : (Math.atan2(c2.b, a2p) * RAD_TO_DEG + 360) % 360;

  const dLp = c2.L - c1.L;
  const dCp = C2p - C1p;

  let dhp = 0;
  if (C1p * C2p !== 0) {
    const diff = h2p - h1p;
    if (Math.abs(diff) <= 180) dhp = diff;
    else if (diff > 180) dhp = diff - 360;
    else dhp = diff + 360;
  }

  const dHp = 2 * Math.sqrt(C1p * C2p) * Math.sin((dhp / 2) * DEG_TO_RAD);

  let avgHp = h1p + h2p;
  if (C1p * C2p !== 0) {
    if (Math.abs(h1p - h2p) <= 180) avgHp = (h1p + h2p) / 2;
    else if (h1p + h2p < 360) avgHp = (h1p + h2p + 360) / 2;
    else avgHp = (h1p + h2p - 360) / 2;
  }

  const T =
    1 -
    0.17 * Math.cos((avgHp - 30) * DEG_TO_RAD) +
    0.24 * Math.cos(2 * avgHp * DEG_TO_RAD) +
    0.32 * Math.cos((3 * avgHp + 6) * DEG_TO_RAD) -
    0.2 * Math.cos((4 * avgHp - 63) * DEG_TO_RAD);

  const avgLMinus50Sq = (avgL - 50) * (avgL - 50);
  const SL = 1 + (0.015 * avgLMinus50Sq) / Math.sqrt(20 + avgLMinus50Sq);
  const SC = 1 + 0.045 * avgCp;
  const SH = 1 + 0.015 * avgCp * T;

  const dTheta = 30 * Math.exp(-Math.pow((avgHp - 275) / 25, 2));
  const avgCp7 = Math.pow(avgCp, 7);
  const RC = 2 * Math.sqrt(avgCp7 / (avgCp7 + POW_25_7));
  const RT = -RC * Math.sin(2 * dTheta * DEG_TO_RAD);

  const termL = dLp / SL;
  const termC = dCp / SC;
  const termH = dHp / SH;

  return Math.sqrt(termL * termL + termC * termC + termH * termH + RT * termC * termH);
}

export function findClosestColor(
  targetHex: string,
  candidates: readonly BeadColor[],
): BeadColor | null {
  if (candidates.length === 0) return null;
  const targetLab = hexToLab(targetHex);
  let best = candidates[0];
  let bestDist = Infinity;

  for (const candidate of candidates) {
    if (candidate.hex.toLowerCase() === targetHex.toLowerCase()) {
      return candidate;
    }
    const dist = deltaE2000(targetLab, hexToLab(candidate.hex));
    if (dist < bestDist) {
      bestDist = dist;
      best = candidate;
    }
  }

  return best;
}

/**
 * Re-mapea un mapa de cuentas (`PinId -> ColorId`) desde una paleta origen
 * a los colores perceptualmente más cercanos (CIEDE2000) de una paleta destino.
 */
export function remapBeadsToPalette(
  beads: Readonly<Record<string, string>>,
  sourceColorMap: ReadonlyMap<string, BeadColor>,
  targetColors: readonly BeadColor[],
): Record<string, string> {
  if (targetColors.length === 0) return {};

  const targetById = new Map(targetColors.map((c) => [c.id, c]));
  const memo = new Map<string, string>();
  const remapped: Record<string, string> = {};

  for (const [pinId, oldColorId] of Object.entries(beads)) {
    if (targetById.has(oldColorId)) {
      remapped[pinId] = oldColorId;
      continue;
    }

    let nextId = memo.get(oldColorId);
    if (!nextId) {
      const sourceColor = sourceColorMap.get(oldColorId);
      const closest = sourceColor
        ? findClosestColor(sourceColor.hex, targetColors)
        : targetColors[0];
      if (!closest) continue;
      nextId = closest.id;
      memo.set(oldColorId, nextId);
    }
    remapped[pinId] = nextId;
  }

  return remapped;
}
