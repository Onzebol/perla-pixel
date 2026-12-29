export type BeadSize = 'midi' | 'mini' | 'maxi';

export const BEAD_SIZE_MM: Record<BeadSize, number> = {
  midi: 5.0,
  mini: 2.5,
  maxi: 10.0,
};

export const BEAD_SIZE_LABELS: Record<BeadSize, { name: string; detail: string }> = {
  midi: { name: 'Midi', detail: '5 mm · Estándar (Hama Midi, Pyssla, Perler)' },
  mini: { name: 'Mini', detail: '2,5 mm · Detalle fino' },
  maxi: { name: 'Maxi', detail: '10 mm · Infantil (3+ años)' },
};

export const STANDARD_PLATE_SIZE = 29;
export const MEDIUM_SQUARE_SIZE = 21;
export const SMALL_SQUARE_SIZE = 14;
export const MIN_CUSTOM_DIMENSION = 5;
export const MAX_CUSTOM_DIMENSION = 150;
export const MIN_MULTI_PLATES = 1;
export const MAX_MULTI_PLATES = 6;

export type BoardGeometry = 'square' | 'hex' | 'circle' | 'shaped';

export type BoardConfig =
  | { kind: 'square-small' }
  | { kind: 'square-medium' }
  | { kind: 'square-large' }
  | { kind: 'square-multi'; platesX: number; platesY: number }
  | { kind: 'square-custom'; width: number; height: number }
  | { kind: 'hex-small' }
  | { kind: 'hex-medium' }
  | { kind: 'hex-large' }
  | { kind: 'circle-small' }
  | { kind: 'circle-large' }
  | { kind: 'heart-small' }
  | { kind: 'heart-large' }
  | { kind: 'star-small' }
  | { kind: 'star-large' }
  | { kind: 'flower' }
  | { kind: 'cat' }
  | { kind: 'bunny' }
  | { kind: 'pony' };

/** Las 8 placas físicas reales verificadas y marcadas como propias en la app. */
export const OWNED_BOARD_KINDS: ReadonlySet<BoardConfig['kind']> = new Set<BoardConfig['kind']>([
  'square-medium',
  'circle-small',
  'star-small',
  'heart-small',
  'flower',
  'cat',
  'bunny',
  'pony',
]);

export function isOwnedBoardKind(kind: BoardConfig['kind']): boolean {
  return OWNED_BOARD_KINDS.has(kind);
}

export interface Pin {
  readonly id: string;
  /** Normalized physical X coordinate (1.0 = 1 bead diameter). */
  readonly x: number;
  /** Normalized physical Y coordinate (1.0 = 1 bead diameter). */
  readonly y: number;
  /** IDs of physically adjacent pins (always symmetric). */
  readonly neighbors: readonly string[];
  readonly col?: number;
  readonly row?: number;
  readonly plateX?: number;
  readonly plateY?: number;
  readonly ring?: number;
  readonly ringIndex?: number;
  readonly q?: number;
  readonly r?: number;
}

export interface BoundingBox {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  /** Outer bead-to-bead width in bead diameters: (maxX - minX) + 1. */
  readonly width: number;
  /** Outer bead-to-bead height in bead diameters: (maxY - minY) + 1. */
  readonly height: number;
  readonly centerX: number;
  readonly centerY: number;
}

export interface PhysicalDimensions {
  readonly widthMm: number;
  readonly heightMm: number;
  readonly widthCm: number;
  readonly heightCm: number;
}

export interface BoardSpec {
  readonly id: string;
  readonly name: string;
  readonly geometry: BoardGeometry;
  readonly config: BoardConfig;
  readonly pins: readonly Pin[];
  readonly pinById: ReadonlyMap<string, Pin>;
  readonly bounds: BoundingBox;
  /** Plate size in pins (29) when the board is a multi-plate grid. */
  readonly plateSize?: number;
  readonly platesX?: number;
  readonly platesY?: number;
  /** Column/row counts when built on a rectangular grid. */
  readonly cols?: number;
  readonly rows?: number;
}
