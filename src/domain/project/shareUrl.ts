import { createBoard, normalizeBoardConfig, type BeadSize, type BoardConfig } from '../boards';
import {
  BUILTIN_PALETTES_MAP,
  isValidHexColor,
  type BeadColor,
  type BeadFinish,
  type ColorPalette,
} from '../color';
import type { BeadMap } from '../drawing';

export const SHARE_HASH_PREFIX = '#p=';
export const SHARE_SCHEMA_VERSION = 1;
export const MAX_RECOMMENDED_SHARE_URL_LENGTH = 4000;

export interface SharedProjectData {
  readonly boardConfig: BoardConfig;
  readonly beadSize: BeadSize;
  readonly paletteId: string;
  readonly customPalette?: ColorPalette;
  readonly beads: Record<string, string>;
}

export type DecodeShareResult =
  | { readonly ok: true; readonly project: SharedProjectData }
  | { readonly ok: false; readonly error: string };

const BEAD_SIZES: readonly BeadSize[] = ['midi', 'mini', 'maxi'];
const BUILTIN_IDS: readonly string[] = ['hama-midi', 'ikea-pyssla', 'perler'];
const FINISHES: readonly BeadFinish[] = ['solid', 'translucent', 'neon', 'pearl', 'glow'];

type CompactBoardTag = number | [number, number, number];
type CompactCustomColor = [string, string, string, string, number]; // [code, name, hexNoHash, symbol, finishIdx]

interface CompactMetaV1 {
  b: CompactBoardTag;
  s: number;
  p: number | string;
  pn?: string;
  c: Array<string | CompactCustomColor>;
}

function encodeBoardTag(config: BoardConfig): CompactBoardTag {
  switch (config.kind) {
    case 'square-small':
      return 0;
    case 'square-medium':
      return 13;
    case 'square-large':
      return 1;
    case 'square-multi':
      return [2, config.platesX, config.platesY];
    case 'square-custom':
      return [3, config.width, config.height];
    case 'hex-small':
      return 4;
    case 'hex-medium':
      return 5;
    case 'hex-large':
      return 6;
    case 'circle-small':
      return 7;
    case 'circle-large':
      return 8;
    case 'heart-small':
      return 9;
    case 'heart-large':
      return 10;
    case 'star-small':
      return 11;
    case 'star-large':
      return 12;
    case 'flower':
      return 14;
    case 'bunny':
      return 15;
    case 'pony':
      return 16;
    case 'cat':
      return 17;
  }
}

function decodeBoardTag(tag: unknown): BoardConfig | null {
  if (typeof tag === 'number') {
    switch (tag) {
      case 0:
        return { kind: 'square-small' };
      case 13:
        return { kind: 'square-medium' };
      case 1:
        return { kind: 'square-large' };
      case 4:
        return { kind: 'hex-small' };
      case 5:
        return { kind: 'hex-medium' };
      case 6:
        return { kind: 'hex-large' };
      case 7:
        return { kind: 'circle-small' };
      case 8:
        return { kind: 'circle-large' };
      case 9:
        return { kind: 'heart-small' };
      case 10:
        return { kind: 'heart-large' };
      case 11:
        return { kind: 'star-small' };
      case 12:
        return { kind: 'star-large' };
      case 14:
        return { kind: 'flower' };
      case 15:
        return { kind: 'bunny' };
      case 16:
        return { kind: 'pony' };
      case 17:
        return { kind: 'cat' };
      default:
        return null;
    }
  }
  if (Array.isArray(tag) && tag.length === 3) {
    const [kind, a, b] = tag;
    if (
      typeof a !== 'number' ||
      typeof b !== 'number' ||
      !Number.isFinite(a) ||
      !Number.isFinite(b)
    ) {
      return null;
    }
    if (kind === 2) {
      return normalizeBoardConfig({ kind: 'square-multi', platesX: a, platesY: b });
    }
    if (kind === 3) {
      return normalizeBoardConfig({ kind: 'square-custom', width: a, height: b });
    }
  }
  return null;
}

function writeVarint(out: number[], value: number): void {
  let v = value >>> 0;
  while (v >= 0x80) {
    out.push((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  out.push(v);
}

function readVarint(bytes: Uint8Array, state: { offset: number }): number | null {
  let result = 0;
  let shift = 0;
  while (state.offset < bytes.length) {
    const byte = bytes[state.offset++];
    result |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) {
      return result >>> 0;
    }
    shift += 7;
    if (shift > 28) return null;
  }
  return null;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(input: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(input)) {
    return null;
  }
  try {
    const padded =
      input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

/**
 * Codifica un diseño completo (base, tamaño de cuenta, paleta y abalorios)
 * en un token compacto URL-safe (`1.<base64url>`) usando tabla de colores y RLE binario.
 */
export function encodeProjectToShareToken(params: {
  readonly boardConfig: BoardConfig;
  readonly beadSize: BeadSize;
  readonly palette: ColorPalette;
  readonly beads: BeadMap;
}): string {
  const normalizedConfig = normalizeBoardConfig(params.boardConfig);
  const board = createBoard(normalizedConfig);
  const paletteColorMap = new Map(params.palette.colors.map((c) => [c.id, c]));

  // Build ordered table of colors actually used on the board (1-based index; 0 = empty pin)
  const usedColorIds: string[] = [];
  const colorToIndex = new Map<string, number>();

  for (const pin of board.pins) {
    const colorId = params.beads[pin.id];
    if (!colorId) continue;
    if (!colorToIndex.has(colorId)) {
      usedColorIds.push(colorId);
      colorToIndex.set(colorId, usedColorIds.length);
    }
  }

  const builtinIdx = BUILTIN_IDS.indexOf(params.palette.id);
  const isCustomPalette = builtinIdx === -1;

  const compactColors: Array<string | CompactCustomColor> = isCustomPalette
    ? usedColorIds.map((id, i) => {
        const c = paletteColorMap.get(id);
        const code = c?.code ?? `C${i + 1}`;
        const name = c?.name ?? `Color ${i + 1}`;
        const hex = (c?.hex ?? '#888888').replace('#', '').toUpperCase();
        const symbol = c?.symbol ?? String((i + 1) % 10);
        const finishIdx = Math.max(0, FINISHES.indexOf(c?.finish ?? 'solid'));
        return [code, name, hex, symbol, finishIdx];
      })
    : usedColorIds;

  const meta: CompactMetaV1 = {
    b: encodeBoardTag(normalizedConfig),
    s: Math.max(0, BEAD_SIZES.indexOf(params.beadSize)),
    p: isCustomPalette ? params.palette.id : builtinIdx,
    ...(isCustomPalette ? { pn: params.palette.name } : {}),
    c: compactColors,
  };

  const metaBytes = new TextEncoder().encode(JSON.stringify(meta));
  const out: number[] = [];
  writeVarint(out, metaBytes.length);
  for (let i = 0; i < metaBytes.length; i++) {
    out.push(metaBytes[i]);
  }

  // Run-length encode pin colors in deterministic board.pins order.
  // Trailing empty pins are omitted cleanly because decoding stops at end-of-stream!
  let lastNonEmpty = -1;
  for (let i = board.pins.length - 1; i >= 0; i--) {
    if (params.beads[board.pins[i].id]) {
      lastNonEmpty = i;
      break;
    }
  }

  let i = 0;
  while (i <= lastNonEmpty) {
    const val = colorToIndex.get(params.beads[board.pins[i].id] ?? '') ?? 0;
    let run = 1;
    while (
      i + run <= lastNonEmpty &&
      (colorToIndex.get(params.beads[board.pins[i + run].id] ?? '') ?? 0) === val
    ) {
      run++;
    }

    // Fast 1-byte packed run when colorIdx in [0..14] and run in [1..15]
    if (val <= 14 && run <= 15) {
      out.push((val << 4) | run);
    } else {
      // Escape marker: high nibble 0xF (0xF0) + varint colorIdx + varint run
      out.push(0xf0);
      writeVarint(out, val);
      writeVarint(out, run);
    }

    i += run;
  }

  return `${SHARE_SCHEMA_VERSION}.${bytesToBase64Url(new Uint8Array(out))}`;
}

export function decodeProjectFromShareToken(rawToken: string): DecodeShareResult {
  const token = rawToken.trim();
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) {
    return { ok: false, error: 'El enlace compartido no tiene un formato válido.' };
  }

  const version = Number.parseInt(token.slice(0, dotIdx), 10);
  if (version !== SHARE_SCHEMA_VERSION) {
    return {
      ok: false,
      error: 'Este enlace pertenece a una versión no compatible de Perla Pixel.',
    };
  }

  const bytes = base64UrlToBytes(token.slice(dotIdx + 1));
  if (!bytes || bytes.length < 2) {
    return { ok: false, error: 'El enlace compartido está incompleto o dañado.' };
  }

  const reader = { offset: 0 };
  const metaLen = readVarint(bytes, reader);
  if (metaLen === null || metaLen === 0 || reader.offset + metaLen > bytes.length) {
    return { ok: false, error: 'El enlace compartido está incompleto o dañado.' };
  }

  let meta: CompactMetaV1;
  try {
    const metaStr = new TextDecoder().decode(
      bytes.subarray(reader.offset, reader.offset + metaLen),
    );
    meta = JSON.parse(metaStr) as CompactMetaV1;
  } catch {
    return { ok: false, error: 'No se pudo leer la configuración del enlace compartido.' };
  }
  reader.offset += metaLen;

  const boardConfig = decodeBoardTag(meta.b);
  if (!boardConfig) {
    return { ok: false, error: 'La base indicada en el enlace compartido no es válida.' };
  }

  const beadSize = BEAD_SIZES[meta.s];
  if (!beadSize) {
    return { ok: false, error: 'El tamaño de abalorio del enlace compartido no es válido.' };
  }

  if (!Array.isArray(meta.c)) {
    return { ok: false, error: 'La tabla de colores del enlace compartido no es válida.' };
  }

  let paletteId: string;
  let customPalette: ColorPalette | undefined;
  const colorIds: string[] = [];

  if (typeof meta.p === 'number') {
    const builtinId = BUILTIN_IDS[meta.p];
    if (!builtinId || !BUILTIN_PALETTES_MAP.has(builtinId)) {
      return { ok: false, error: 'La paleta indicada en el enlace compartido no es válida.' };
    }
    paletteId = builtinId;
    for (const entry of meta.c) {
      if (typeof entry !== 'string' || entry.length === 0) {
        return { ok: false, error: 'La tabla de colores del enlace compartido está dañada.' };
      }
      colorIds.push(entry);
    }
  } else if (typeof meta.p === 'string' && meta.p.length > 0) {
    paletteId = meta.p;
    const customColors: BeadColor[] = [];
    for (let idx = 0; idx < meta.c.length; idx++) {
      const entry = meta.c[idx];
      if (!Array.isArray(entry) || entry.length < 5) {
        return { ok: false, error: 'La paleta personalizada del enlace está dañada.' };
      }
      const [code, name, hexNoHash, symbol, finishIdx] = entry;
      const hex = `#${String(hexNoHash).replace('#', '').toUpperCase()}`;
      if (!isValidHexColor(hex)) {
        return { ok: false, error: 'Un color de la paleta compartida no es válido.' };
      }
      const colorId = `${code || `C${idx + 1}`}`;
      customColors.push({
        id: colorId,
        code: String(code || `C${idx + 1}`),
        name: String(name || `Color ${idx + 1}`),
        hex,
        symbol: String(symbol || String((idx + 1) % 10)),
        finish: FINISHES[finishIdx] ?? 'solid',
      });
      colorIds.push(colorId);
    }
    customPalette = {
      id: paletteId,
      name: typeof meta.pn === 'string' && meta.pn.trim() ? meta.pn.trim() : 'Paleta compartida',
      brand: 'custom',
      description: `Paleta importada desde enlace (${customColors.length} colores).`,
      colors: customColors,
      isCustom: true,
    };
  } else {
    return { ok: false, error: 'La paleta del enlace compartido no es válida.' };
  }

  const board = createBoard(boardConfig);
  const beads: Record<string, string> = {};
  let pinIdx = 0;

  while (reader.offset < bytes.length) {
    const header = bytes[reader.offset++];
    let val: number;
    let run: number;

    if ((header & 0xf0) === 0xf0) {
      const decodedVal = readVarint(bytes, reader);
      const decodedRun = readVarint(bytes, reader);
      if (decodedVal === null || decodedRun === null || decodedRun === 0) {
        return { ok: false, error: 'El enlace compartido está truncado o dañado.' };
      }
      val = decodedVal;
      run = decodedRun;
    } else {
      val = (header >> 4) & 0x0f;
      run = header & 0x0f;
      if (run === 0) {
        return { ok: false, error: 'El enlace compartido contiene datos corruptos.' };
      }
    }

    if (pinIdx + run > board.pins.length) {
      return { ok: false, error: 'El patrón del enlace excede el tamaño de la placa.' };
    }

    if (val > colorIds.length) {
      return { ok: false, error: 'El enlace referencia un color inexistente.' };
    }

    if (val > 0) {
      const colorId = colorIds[val - 1];
      for (let k = 0; k < run; k++) {
        beads[board.pins[pinIdx + k].id] = colorId;
      }
    }
    pinIdx += run;
  }

  return {
    ok: true,
    project: {
      boardConfig,
      beadSize,
      paletteId,
      customPalette,
      beads,
    },
  };
}

export function buildShareUrl(baseHref: string, token: string): string {
  const cleanBase = baseHref.split('#')[0];
  return `${cleanBase}${SHARE_HASH_PREFIX}${token}`;
}

export function extractShareTokenFromHash(hash: string): string | null {
  if (!hash || !hash.startsWith(SHARE_HASH_PREFIX)) {
    return null;
  }
  const token = hash.slice(SHARE_HASH_PREFIX.length).trim();
  return token.length > 0 ? token : null;
}
