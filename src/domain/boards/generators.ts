import {
  BEAD_SIZE_MM,
  MAX_CUSTOM_DIMENSION,
  MAX_MULTI_PLATES,
  MEDIUM_SQUARE_SIZE,
  MIN_CUSTOM_DIMENSION,
  MIN_MULTI_PLATES,
  SMALL_SQUARE_SIZE,
  STANDARD_PLATE_SIZE,
  type BeadSize,
  type BoardConfig,
  type BoardGeometry,
  type BoardSpec,
  type BoundingBox,
  type PhysicalDimensions,
  type Pin,
} from './types';

const SQRT3_OVER_2 = Math.sqrt(3) / 2;
const DEFAULT_HIT_RADIUS = 0.55;
const CIRCLE_INTER_RING_THRESHOLD = 1.25;

interface MutablePin {
  id: string;
  x: number;
  y: number;
  neighbors: string[];
  col?: number;
  row?: number;
  plateX?: number;
  plateY?: number;
  ring?: number;
  ringIndex?: number;
  q?: number;
  r?: number;
}

const HEART_SMALL_MASK: readonly string[] = [
  '..###.....###..',
  '.#####...#####.',
  '#######.#######',
  '###############',
  '###############',
  '###############',
  '.#############.',
  '..###########..',
  '...#########...',
  '....#######....',
  '.....#####.....',
  '......###......',
  '.......#.......',
];

const HEART_LARGE_MASK: readonly string[] = [
  '...#####.........#####...',
  '..#######.......#######..',
  '.#########.....#########.',
  '###########...###########',
  '############.############',
  '#########################',
  '#########################',
  '#########################',
  '#########################',
  '.#######################.',
  '..#####################..',
  '...###################...',
  '....#################....',
  '.....###############.....',
  '......#############......',
  '.......###########.......',
  '........#########........',
  '.........#######.........',
  '..........#####..........',
  '...........###...........',
  '............#............',
];

/**
 * Silueta real de placa de Conejo sobre rejilla hexagonal alterna (filas desplazadas 0,5).
 */
const BUNNY_STAGGERED_MASK: readonly string[] = [
  '.......#......',
  '......##......',
  '.....###......',
  '.....###......',
  '....####..##..',
  '....###..####.',
  '...##########.',
  '..##########..',
  '.#########....',
  '..######......',
  '...#######....',
  '..#########...',
  '.###########..',
  '..###########.',
  '...##########.',
  '.....#########',
  '.....#########',
  '....##########',
  '....########..',
  '..#########...',
  '..##########..',
];

/**
 * Silueta real de placa de Poni / Caballo sobre rejilla hexagonal alterna.
 */
const PONY_STAGGERED_MASK: readonly string[] = [
  '.............##......',
  '............####.....',
  '..........#######....',
  '.........#########...',
  '........###########..',
  '........############.',
  '.........###########.',
  '........#########....',
  '..###..#########.....',
  '.###############.....',
  '.##############......',
  '.##.###########......',
  '.##.###########......',
  '.##..###########.....',
  '###..###########.....',
  '....#####...#####....',
  '...#######..######...',
  '...###..###.###.##...',
  '..###....###.##..##..',
  '.####.....###....###.',
  '.###.......###....##.',
  '............##....##.',
];

const spatialIndexCache = new WeakMap<BoardSpec, Map<string, readonly Pin[]>>();

function spatialCellKey(cx: number, cy: number): string {
  return `${cx},${cy}`;
}

function getSpatialIndex(board: BoardSpec): Map<string, readonly Pin[]> {
  const existing = spatialIndexCache.get(board);
  if (existing) {
    return existing;
  }

  const index = new Map<string, Pin[]>();
  for (const pin of board.pins) {
    const cx = Math.floor(pin.x);
    const cy = Math.floor(pin.y);
    const key = spatialCellKey(cx, cy);
    const bucket = index.get(key);
    if (bucket) {
      bucket.push(pin);
    } else {
      index.set(key, [pin]);
    }
  }

  spatialIndexCache.set(board, index);
  return index;
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min;
  }
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function normalizeBoardConfig(config: BoardConfig): BoardConfig {
  switch (config.kind) {
    case 'square-multi':
      return {
        kind: 'square-multi',
        platesX: clampInt(config.platesX, MIN_MULTI_PLATES, MAX_MULTI_PLATES),
        platesY: clampInt(config.platesY, MIN_MULTI_PLATES, MAX_MULTI_PLATES),
      };
    case 'square-custom':
      return {
        kind: 'square-custom',
        width: clampInt(config.width, MIN_CUSTOM_DIMENSION, MAX_CUSTOM_DIMENSION),
        height: clampInt(config.height, MIN_CUSTOM_DIMENSION, MAX_CUSTOM_DIMENSION),
      };
    default:
      return config;
  }
}

export function computeBoundingBox(pins: readonly Pick<Pin, 'x' | 'y'>[]): BoundingBox {
  if (pins.length === 0) {
    return {
      minX: 0,
      maxX: 0,
      minY: 0,
      maxY: 0,
      width: 0,
      height: 0,
      centerX: 0,
      centerY: 0,
    };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const pin of pins) {
    if (pin.x < minX) minX = pin.x;
    if (pin.x > maxX) maxX = pin.x;
    if (pin.y < minY) minY = pin.y;
    if (pin.y > maxY) maxY = pin.y;
  }

  return {
    minX,
    maxX,
    minY,
    maxY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
  };
}

function finalizeBoard(params: {
  id: string;
  name: string;
  geometry: BoardGeometry;
  config: BoardConfig;
  pins: MutablePin[];
  plateSize?: number;
  platesX?: number;
  platesY?: number;
  cols?: number;
  rows?: number;
}): BoardSpec {
  const pinById = new Map<string, Pin>();
  for (const pin of params.pins) {
    pinById.set(pin.id, pin);
  }

  return {
    id: params.id,
    name: params.name,
    geometry: params.geometry,
    config: params.config,
    pins: params.pins,
    pinById,
    bounds: computeBoundingBox(params.pins),
    plateSize: params.plateSize,
    platesX: params.platesX,
    platesY: params.platesY,
    cols: params.cols,
    rows: params.rows,
  };
}

function buildSquarePins(
  cols: number,
  rows: number,
  plateSize?: number,
  mask?: readonly string[],
): MutablePin[] {
  const pins: MutablePin[] = [];
  const lookup = new Map<string, MutablePin>();

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (mask && mask[row]?.[col] !== '#') {
        continue;
      }
      const id = `${col},${row}`;
      const pin: MutablePin = {
        id,
        x: col,
        y: row,
        neighbors: [],
        col,
        row,
        ...(plateSize
          ? {
              plateX: Math.floor(col / plateSize),
              plateY: Math.floor(row / plateSize),
            }
          : {}),
      };
      pins.push(pin);
      lookup.set(id, pin);
    }
  }

  const offsets: readonly [number, number][] = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  for (const pin of pins) {
    const col = pin.col!;
    const row = pin.row!;
    for (const [dc, dr] of offsets) {
      const neighbor = lookup.get(`${col + dc},${row + dr}`);
      if (neighbor) {
        pin.neighbors.push(neighbor.id);
      }
    }
  }

  return pins;
}

const HEX_DIRECTIONS: readonly [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, -1],
  [-1, 1],
];

function buildHexRegionPins(
  maxRadius: number,
  predicate: (q: number, r: number, s: number) => boolean,
): MutablePin[] {
  const pins: MutablePin[] = [];
  const lookup = new Map<string, MutablePin>();

  for (let r = -maxRadius; r <= maxRadius; r++) {
    for (let q = -maxRadius; q <= maxRadius; q++) {
      const s = -q - r;
      if (!predicate(q, r, s)) {
        continue;
      }
      const id = `${q},${r}`;
      const pin: MutablePin = {
        id,
        x: q + r / 2,
        y: r * SQRT3_OVER_2,
        neighbors: [],
        q,
        r,
      };
      pins.push(pin);
      lookup.set(id, pin);
    }
  }

  for (const pin of pins) {
    const q = pin.q!;
    const r = pin.r!;
    for (const [dq, dr] of HEX_DIRECTIONS) {
      const neighbor = lookup.get(`${q + dq},${r + dr}`);
      if (neighbor) {
        pin.neighbors.push(neighbor.id);
      }
    }
  }

  return pins;
}

function buildHexPins(radius: number): MutablePin[] {
  const m = radius - 1;
  return buildHexRegionPins(
    m,
    (q, r, s) => Math.abs(q) <= m && Math.abs(r) <= m && Math.abs(s) <= m,
  );
}

function buildStarPins(innerRadius: number): MutablePin[] {
  const m = innerRadius;
  return buildHexRegionPins(
    m * 2,
    (q, r, s) => (q >= -m && r >= -m && s >= -m) || (q <= m && r <= m && s <= m),
  );
}

function connectByProximity(pins: MutablePin[], maxDist: number): void {
  const thresholdSq = maxDist * maxDist;
  for (let i = 0; i < pins.length; i++) {
    const a = pins[i];
    for (let j = i + 1; j < pins.length; j++) {
      const b = pins[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      if (dx * dx + dy * dy <= thresholdSq) {
        a.neighbors.push(b.id);
        b.neighbors.push(a.id);
      }
    }
  }
}

function buildStaggeredHexMaskPins(mask: readonly string[]): MutablePin[] {
  const pins: MutablePin[] = [];
  for (let row = 0; row < mask.length; row++) {
    const line = mask[row];
    const xShift = row % 2 === 1 ? 0.5 : 0;
    for (let col = 0; col < line.length; col++) {
      if (line[col] !== '#') continue;
      pins.push({
        id: `${col},${row}`,
        x: col + xShift,
        y: row * SQRT3_OVER_2,
        neighbors: [],
      });
    }
  }
  connectByProximity(pins, 1.15);
  return pins;
}

/**
 * Flor de 7 pétalos simétricos con anillos concéntricos en el centro (1 + 7 + 14 + 21)
 * y 7 pétalos redondeados (3 + 2 + 1 pivotes por pétalo), total 85 pivotes.
 */
function buildFlower7Pins(): MutablePin[] {
  const pins: MutablePin[] = [];
  const petals = 7;

  pins.push({ id: '0,0', x: 0, y: 0, neighbors: [], ring: 0, ringIndex: 0 });

  const innerRings: ReadonlyArray<{ ring: number; radius: number; count: number }> = [
    { ring: 1, radius: 1.12, count: 7 },
    { ring: 2, radius: 2.16, count: 14 },
    { ring: 3, radius: 3.22, count: 21 },
  ];

  for (const { ring, radius, count } of innerRings) {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (2 * Math.PI * i) / count;
      pins.push({
        id: `r${ring},${i}`,
        x: radius * Math.cos(angle),
        y: radius * Math.sin(angle),
        neighbors: [],
        ring,
        ringIndex: i,
      });
    }
  }

  // 7 rounded petals: row 4 (3 pins), row 5 (2 pins), row 6 (1 tip pin)
  const petalRows: ReadonlyArray<{ row: number; radial: number; offsets: readonly number[] }> = [
    { row: 4, radial: 4.18, offsets: [-0.95, 0, 0.95] },
    { row: 5, radial: 5.06, offsets: [-0.48, 0.48] },
    { row: 6, radial: 5.95, offsets: [0] },
  ];

  for (let p = 0; p < petals; p++) {
    const theta = -Math.PI / 2 + (2 * Math.PI * p) / petals;
    const ux = Math.cos(theta);
    const uy = Math.sin(theta);
    const tx = -uy;
    const ty = ux;

    for (const { row, radial, offsets } of petalRows) {
      for (let k = 0; k < offsets.length; k++) {
        const off = offsets[k];
        pins.push({
          id: `p${p},${row},${k}`,
          x: radial * ux + off * tx,
          y: radial * uy + off * ty,
          neighbors: [],
        });
      }
    }
  }

  connectByProximity(pins, 1.32);
  return pins;
}

function buildCirclePins(rings: number): MutablePin[] {
  const pins: MutablePin[] = [];
  const byRing: MutablePin[][] = [];

  const center: MutablePin = {
    id: '0,0',
    x: 0,
    y: 0,
    neighbors: [],
    ring: 0,
    ringIndex: 0,
  };
  pins.push(center);
  byRing.push([center]);

  for (let k = 1; k <= rings; k++) {
    const count = 6 * k;
    const ringPins: MutablePin[] = [];
    for (let i = 0; i < count; i++) {
      const angle = (2 * Math.PI * i) / count;
      const x = Math.abs(Math.cos(angle)) < 1e-12 ? 0 : k * Math.cos(angle);
      const y = Math.abs(Math.sin(angle)) < 1e-12 ? 0 : k * Math.sin(angle);
      const pin: MutablePin = {
        id: `${k},${i}`,
        x,
        y,
        neighbors: [],
        ring: k,
        ringIndex: i,
      };
      pins.push(pin);
      ringPins.push(pin);
    }
    byRing.push(ringPins);
  }

  // Same-ring adjacency for k >= 1
  for (let k = 1; k <= rings; k++) {
    const ringPins = byRing[k];
    const count = ringPins.length;
    for (let i = 0; i < count; i++) {
      const prev = ringPins[(i - 1 + count) % count];
      const next = ringPins[(i + 1) % count];
      ringPins[i].neighbors.push(prev.id, next.id);
    }
  }

  // Inter-ring adjacency between ring k and k + 1 (symmetric by construction)
  const thresholdSq = CIRCLE_INTER_RING_THRESHOLD * CIRCLE_INTER_RING_THRESHOLD;
  for (let k = 0; k < rings; k++) {
    const inner = byRing[k];
    const outer = byRing[k + 1];
    for (const a of inner) {
      for (const b of outer) {
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        if (dx * dx + dy * dy <= thresholdSq) {
          a.neighbors.push(b.id);
          b.neighbors.push(a.id);
        }
      }
    }
  }

  return pins;
}

export function createBoard(rawConfig: BoardConfig): BoardSpec {
  const config = normalizeBoardConfig(rawConfig);

  switch (config.kind) {
    case 'square-small': {
      const pins = buildSquarePins(SMALL_SQUARE_SIZE, SMALL_SQUARE_SIZE);
      return finalizeBoard({
        id: 'square-small',
        name: 'Cuadrada pequeña (14×14)',
        geometry: 'square',
        config,
        pins,
        cols: SMALL_SQUARE_SIZE,
        rows: SMALL_SQUARE_SIZE,
      });
    }
    case 'square-medium': {
      const pins = buildSquarePins(MEDIUM_SQUARE_SIZE, MEDIUM_SQUARE_SIZE);
      return finalizeBoard({
        id: 'square-medium',
        name: 'Cuadrada mediana (20×20)',
        geometry: 'square',
        config,
        pins,
        cols: MEDIUM_SQUARE_SIZE,
        rows: MEDIUM_SQUARE_SIZE,
      });
    }
    case 'square-large': {
      const pins = buildSquarePins(STANDARD_PLATE_SIZE, STANDARD_PLATE_SIZE);
      return finalizeBoard({
        id: 'square-large',
        name: 'Cuadrada estándar (29×29)',
        geometry: 'square',
        config,
        pins,
        cols: STANDARD_PLATE_SIZE,
        rows: STANDARD_PLATE_SIZE,
      });
    }
    case 'square-multi': {
      const cols = config.platesX * STANDARD_PLATE_SIZE;
      const rows = config.platesY * STANDARD_PLATE_SIZE;
      const pins = buildSquarePins(cols, rows, STANDARD_PLATE_SIZE);
      return finalizeBoard({
        id: `square-multi-${config.platesX}x${config.platesY}`,
        name: `Multi-placa ${config.platesX}×${config.platesY} (${cols}×${rows})`,
        geometry: 'square',
        config,
        pins,
        plateSize: STANDARD_PLATE_SIZE,
        platesX: config.platesX,
        platesY: config.platesY,
        cols,
        rows,
      });
    }
    case 'square-custom': {
      const pins = buildSquarePins(config.width, config.height);
      return finalizeBoard({
        id: `square-custom-${config.width}x${config.height}`,
        name: `Personalizada (${config.width}×${config.height})`,
        geometry: 'square',
        config,
        pins,
        cols: config.width,
        rows: config.height,
      });
    }
    case 'hex-small': {
      const pins = buildHexPins(8);
      return finalizeBoard({
        id: 'hex-small',
        name: 'Hexágono pequeño',
        geometry: 'hex',
        config,
        pins,
      });
    }
    case 'hex-medium': {
      const pins = buildHexPins(13);
      return finalizeBoard({
        id: 'hex-medium',
        name: 'Hexágono mediano',
        geometry: 'hex',
        config,
        pins,
      });
    }
    case 'hex-large': {
      const pins = buildHexPins(16);
      return finalizeBoard({
        id: 'hex-large',
        name: 'Hexágono grande',
        geometry: 'hex',
        config,
        pins,
      });
    }
    case 'circle-small': {
      const pins = buildCirclePins(7);
      return finalizeBoard({
        id: 'circle-small',
        name: 'Círculo pequeño',
        geometry: 'circle',
        config,
        pins,
      });
    }
    case 'circle-large': {
      const pins = buildCirclePins(14);
      return finalizeBoard({
        id: 'circle-large',
        name: 'Círculo grande',
        geometry: 'circle',
        config,
        pins,
      });
    }
    case 'heart-small': {
      const rows = HEART_SMALL_MASK.length;
      const cols = HEART_SMALL_MASK[0].length;
      const pins = buildSquarePins(cols, rows, undefined, HEART_SMALL_MASK);
      return finalizeBoard({
        id: 'heart-small',
        name: 'Corazón pequeño',
        geometry: 'shaped',
        config,
        pins,
        cols,
        rows,
      });
    }
    case 'heart-large': {
      const rows = HEART_LARGE_MASK.length;
      const cols = HEART_LARGE_MASK[0].length;
      const pins = buildSquarePins(cols, rows, undefined, HEART_LARGE_MASK);
      return finalizeBoard({
        id: 'heart-large',
        name: 'Corazón grande',
        geometry: 'shaped',
        config,
        pins,
        cols,
        rows,
      });
    }
    case 'star-small': {
      const pins = buildStarPins(5);
      return finalizeBoard({
        id: 'star-small',
        name: 'Estrella pequeña',
        geometry: 'shaped',
        config,
        pins,
      });
    }
    case 'star-large': {
      const pins = buildStarPins(6);
      return finalizeBoard({
        id: 'star-large',
        name: 'Estrella grande',
        geometry: 'shaped',
        config,
        pins,
      });
    }
    case 'flower': {
      const pins = buildFlower7Pins();
      return finalizeBoard({
        id: 'flower',
        name: 'Flor (7 pétalos)',
        geometry: 'shaped',
        config,
        pins,
      });
    }
    case 'bunny': {
      const pins = buildStaggeredHexMaskPins(BUNNY_STAGGERED_MASK);
      return finalizeBoard({
        id: 'bunny',
        name: 'Conejo',
        geometry: 'shaped',
        config,
        pins,
      });
    }
    case 'pony': {
      const pins = buildStaggeredHexMaskPins(PONY_STAGGERED_MASK);
      return finalizeBoard({
        id: 'pony',
        name: 'Poni / Caballo',
        geometry: 'shaped',
        config,
        pins,
      });
    }
  }
}

/**
 * Finds the nearest pin to a normalized board coordinate (x, y) within `maxDistance`.
 * Uses a 1-unit spatial hash grid for O(1) lookup regardless of board size.
 */
export function hitTest(
  board: BoardSpec,
  x: number,
  y: number,
  maxDistance: number = DEFAULT_HIT_RADIUS,
): Pin | null {
  if (board.pins.length === 0 || maxDistance < 0) {
    return null;
  }

  const index = getSpatialIndex(board);
  const cx = Math.floor(x);
  const cy = Math.floor(y);
  const cellRadius = Math.ceil(maxDistance);
  const maxDistSq = maxDistance * maxDistance;

  let bestPin: Pin | null = null;
  let bestDistSq = maxDistSq;

  for (let dy = -cellRadius; dy <= cellRadius; dy++) {
    for (let dx = -cellRadius; dx <= cellRadius; dx++) {
      const bucket = index.get(spatialCellKey(cx + dx, cy + dy));
      if (!bucket) {
        continue;
      }
      for (const pin of bucket) {
        const px = pin.x - x;
        const py = pin.y - y;
        const distSq = px * px + py * py;
        if (distSq <= bestDistSq) {
          bestDistSq = distSq;
          bestPin = pin;
        }
      }
    }
  }

  return bestPin;
}

export function getPhysicalDimensions(board: BoardSpec, beadSize: BeadSize): PhysicalDimensions {
  const beadMm = BEAD_SIZE_MM[beadSize];
  const widthMm = board.bounds.width * beadMm;
  const heightMm = board.bounds.height * beadMm;
  return {
    widthMm,
    heightMm,
    widthCm: widthMm / 10,
    heightCm: heightMm / 10,
  };
}

export function formatDimensionsCm(dims: PhysicalDimensions): string {
  const fmt = (value: number) => value.toFixed(1).replace('.', ',');
  return `${fmt(dims.widthCm)} × ${fmt(dims.heightCm)} cm`;
}
