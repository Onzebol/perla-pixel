import { createBoard, normalizeBoardConfig, type BeadSize, type BoardConfig } from '../boards';
import { isValidHexColor, type BeadColor, type BeadFinish, type ColorPalette } from '../color';
import type { BeadMap } from '../drawing';

export const PROJECT_FILE_FORMAT = 'perla-pixel';
export const PROJECT_FILE_VERSION = 1;
export const PROJECT_FILE_EXTENSION = '.perlapixel';

export interface PerlaPixelProject {
  readonly id: string;
  readonly name: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly boardConfig: BoardConfig;
  readonly beadSize: BeadSize;
  readonly paletteId: string;
  readonly customPalette?: ColorPalette;
  readonly beads: Record<string, string>;
}

export interface PerlaPixelFileV1 {
  readonly format: typeof PROJECT_FILE_FORMAT;
  readonly version: typeof PROJECT_FILE_VERSION;
  readonly name: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly boardConfig: BoardConfig;
  readonly beadSize: BeadSize;
  readonly paletteId: string;
  readonly customPalette?: ColorPalette;
  readonly beads: Record<string, string>;
}

export type ParseProjectFileResult =
  | { readonly ok: true; readonly data: PerlaPixelFileV1 }
  | { readonly ok: false; readonly error: string };

const VALID_BEAD_SIZES = new Set<BeadSize>(['midi', 'mini', 'maxi']);
const VALID_FINISHES = new Set<BeadFinish>(['solid', 'translucent', 'neon', 'pearl', 'glow']);
const VALID_BOARD_KINDS = new Set<BoardConfig['kind']>([
  'square-small',
  'square-medium',
  'square-large',
  'square-multi',
  'square-custom',
  'hex-small',
  'hex-medium',
  'hex-large',
  'circle-small',
  'circle-large',
  'heart-small',
  'heart-large',
  'star-small',
  'star-large',
  'flower',
  'cat',
  'bunny',
  'pony',
]);

function validateBoardConfig(raw: unknown): BoardConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.kind !== 'string' || !VALID_BOARD_KINDS.has(obj.kind as BoardConfig['kind'])) {
    return null;
  }

  switch (obj.kind) {
    case 'square-multi':
      if (typeof obj.platesX !== 'number' || typeof obj.platesY !== 'number') return null;
      return normalizeBoardConfig({
        kind: 'square-multi',
        platesX: obj.platesX,
        platesY: obj.platesY,
      });
    case 'square-custom':
      if (typeof obj.width !== 'number' || typeof obj.height !== 'number') return null;
      return normalizeBoardConfig({
        kind: 'square-custom',
        width: obj.width,
        height: obj.height,
      });
    default:
      return { kind: obj.kind } as BoardConfig;
  }
}

function validateCustomPalette(raw: unknown): ColorPalette | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.id !== 'string' || typeof obj.name !== 'string' || !Array.isArray(obj.colors)) {
    return null;
  }
  const colors: BeadColor[] = [];
  for (const item of obj.colors) {
    if (!item || typeof item !== 'object') return null;
    const c = item as Record<string, unknown>;
    if (
      typeof c.id !== 'string' ||
      typeof c.code !== 'string' ||
      typeof c.name !== 'string' ||
      typeof c.hex !== 'string' ||
      !isValidHexColor(c.hex)
    ) {
      return null;
    }
    const finish =
      typeof c.finish === 'string' && VALID_FINISHES.has(c.finish as BeadFinish)
        ? (c.finish as BeadFinish)
        : 'solid';
    colors.push({
      id: c.id,
      code: c.code,
      name: c.name,
      hex: c.hex.toUpperCase(),
      symbol: typeof c.symbol === 'string' && c.symbol.length > 0 ? c.symbol : c.code.slice(0, 1),
      finish,
    });
  }
  return {
    id: obj.id,
    name: obj.name.trim() || 'Paleta importada',
    brand: 'custom',
    description:
      typeof obj.description === 'string'
        ? obj.description
        : `Paleta importada (${colors.length} colores).`,
    colors,
    isCustom: true,
  };
}

export function serializeProjectFile(params: {
  readonly name: string;
  readonly createdAt?: string;
  readonly updatedAt?: string;
  readonly boardConfig: BoardConfig;
  readonly beadSize: BeadSize;
  readonly palette: ColorPalette;
  readonly beads: BeadMap;
}): string {
  const now = new Date().toISOString();
  const payload: PerlaPixelFileV1 = {
    format: PROJECT_FILE_FORMAT,
    version: PROJECT_FILE_VERSION,
    name: params.name.trim() || 'Sin título',
    createdAt: params.createdAt ?? now,
    updatedAt: params.updatedAt ?? now,
    boardConfig: normalizeBoardConfig(params.boardConfig),
    beadSize: params.beadSize,
    paletteId: params.palette.id,
    ...(params.palette.isCustom ? { customPalette: params.palette } : {}),
    beads: { ...params.beads },
  };
  return JSON.stringify(payload, null, 2);
}

export function parseProjectFile(rawText: string): ParseProjectFileResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      ok: false,
      error: 'El archivo no contiene un JSON válido de Perla Pixel.',
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Estructura de archivo .perlapixel no válida.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.format !== PROJECT_FILE_FORMAT) {
    return {
      ok: false,
      error: 'Este archivo no corresponde al formato .perlapixel.',
    };
  }

  if (obj.version !== PROJECT_FILE_VERSION) {
    return {
      ok: false,
      error: `Versión de archivo (${String(obj.version)}) no compatible.`,
    };
  }

  const boardConfig = validateBoardConfig(obj.boardConfig);
  if (!boardConfig) {
    return { ok: false, error: 'La configuración de placa del archivo no es válida.' };
  }

  if (typeof obj.beadSize !== 'string' || !VALID_BEAD_SIZES.has(obj.beadSize as BeadSize)) {
    return { ok: false, error: 'El tamaño de abalorio del archivo no es válido.' };
  }

  if (typeof obj.paletteId !== 'string' || obj.paletteId.trim().length === 0) {
    return { ok: false, error: 'Falta el identificador de paleta en el archivo.' };
  }

  let customPalette: ColorPalette | undefined;
  if (obj.customPalette !== undefined) {
    const validated = validateCustomPalette(obj.customPalette);
    if (!validated) {
      return { ok: false, error: 'La paleta personalizada del archivo está dañada.' };
    }
    customPalette = validated;
  }

  if (!obj.beads || typeof obj.beads !== 'object' || Array.isArray(obj.beads)) {
    return { ok: false, error: 'El mapa de cuentas del archivo no es válido.' };
  }

  const board = createBoard(boardConfig);
  const beads: Record<string, string> = {};
  for (const [pinId, colorId] of Object.entries(obj.beads as Record<string, unknown>)) {
    if (typeof colorId === 'string' && colorId.length > 0 && board.pinById.has(pinId)) {
      beads[pinId] = colorId;
    }
  }

  const now = new Date().toISOString();
  return {
    ok: true,
    data: {
      format: PROJECT_FILE_FORMAT,
      version: PROJECT_FILE_VERSION,
      name: typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim() : 'Diseño importado',
      createdAt: typeof obj.createdAt === 'string' ? obj.createdAt : now,
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : now,
      boardConfig,
      beadSize: obj.beadSize as BeadSize,
      paletteId: obj.paletteId,
      ...(customPalette ? { customPalette } : {}),
      beads,
    },
  };
}

export function sanitizeFilename(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'perla-pixel';
}
