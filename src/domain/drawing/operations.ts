import { hitTest, type BoardSpec, type Pin } from '../boards';

export type DrawingTool =
  | 'pencil'
  | 'eraser'
  | 'fill'
  | 'eyedropper'
  | 'line'
  | 'rectangle'
  | 'circle'
  | 'pan'
  | 'move-design';

export type SymmetryMode = 'none' | 'horizontal' | 'vertical' | 'quad';

export type ViewMode = 'realistic' | 'ironed' | 'flat';

export type BoardBaseTheme = 'light' | 'neutral' | 'dark' | 'wood';

export const BOARD_BASE_THEMES: ReadonlyArray<{
  readonly id: BoardBaseTheme;
  readonly label: string;
  readonly swatchHex: string;
}> = [
  { id: 'light', label: 'Base blanca', swatchHex: '#FBFDFE' },
  { id: 'neutral', label: 'Base gris suave', swatchHex: '#CBD5E1' },
  { id: 'dark', label: 'Base oscura', swatchHex: '#1E293B' },
  { id: 'wood', label: 'Base madera', swatchHex: '#D9B99B' },
];

export type BeadMap = Readonly<Record<string, string>>;

const SYMMETRY_HIT_TOLERANCE = 0.3;

export function getSymmetryPins(board: BoardSpec, pin: Pin, symmetry: SymmetryMode): Pin[] {
  if (symmetry === 'none') {
    return [pin];
  }

  const { centerX, centerY } = board.bounds;
  const mirroredX = 2 * centerX - pin.x;
  const mirroredY = 2 * centerY - pin.y;

  const candidates: Array<[number, number]> = [[pin.x, pin.y]];
  if (symmetry === 'horizontal' || symmetry === 'quad') {
    candidates.push([mirroredX, pin.y]);
  }
  if (symmetry === 'vertical' || symmetry === 'quad') {
    candidates.push([pin.x, mirroredY]);
  }
  if (symmetry === 'quad') {
    candidates.push([mirroredX, mirroredY]);
  }

  const seen = new Set<string>([pin.id]);
  const result: Pin[] = [pin];

  for (let i = 1; i < candidates.length; i++) {
    const [cx, cy] = candidates[i];
    const match = hitTest(board, cx, cy, SYMMETRY_HIT_TOLERANCE);
    if (match && !seen.has(match.id)) {
      seen.add(match.id);
      result.push(match);
    }
  }

  return result;
}

export function expandPinIdsWithSymmetry(
  board: BoardSpec,
  pinIds: readonly string[],
  symmetry: SymmetryMode,
): string[] {
  if (symmetry === 'none') {
    return Array.from(new Set(pinIds)).filter((id) => board.pinById.has(id));
  }

  const expanded = new Set<string>();
  for (const id of pinIds) {
    const pin = board.pinById.get(id);
    if (!pin) continue;
    for (const symPin of getSymmetryPins(board, pin, symmetry)) {
      expanded.add(symPin.id);
    }
  }
  return Array.from(expanded);
}

/**
 * Interpola el segmento entre dos pivotes para evitar huecos al mover rápido
 * el ratón o el dedo. Funciona en cualquier geometría de placa.
 */
export function getInterpolatedPinIds(board: BoardSpec, fromPin: Pin, toPin: Pin): string[] {
  if (fromPin.id === toPin.id) {
    return [fromPin.id];
  }

  const dx = toPin.x - fromPin.x;
  const dy = toPin.y - fromPin.y;
  const dist = Math.hypot(dx, dy);
  const steps = Math.max(1, Math.ceil(dist / 0.3));

  const seen = new Set<string>([fromPin.id]);
  const ids: string[] = [fromPin.id];

  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const x = fromPin.x + dx * t;
    const y = fromPin.y + dy * t;
    const hit = hitTest(board, x, y, 0.52);
    if (hit && !seen.has(hit.id)) {
      seen.add(hit.id);
      ids.push(hit.id);
    }
  }

  if (!seen.has(toPin.id)) {
    ids.push(toPin.id);
  }

  return ids;
}

/**
 * Calcula los pivotes de una línea recta. Usa Bresenham en rejillas cuadradas
 * y muestreo geométrico fino en rejillas hexagonales/circulares.
 */
export function getLinePinIds(board: BoardSpec, startPin: Pin, endPin: Pin): string[] {
  if (
    startPin.col !== undefined &&
    startPin.row !== undefined &&
    endPin.col !== undefined &&
    endPin.row !== undefined
  ) {
    const ids: string[] = [];
    let c0 = startPin.col;
    let r0 = startPin.row;
    const c1 = endPin.col;
    const r1 = endPin.row;

    const dc = Math.abs(c1 - c0);
    const dr = Math.abs(r1 - r0);
    const sc = c0 < c1 ? 1 : -1;
    const sr = r0 < r1 ? 1 : -1;
    let err = dc - dr;

    while (true) {
      const id = `${c0},${r0}`;
      if (board.pinById.has(id)) {
        ids.push(id);
      }
      if (c0 === c1 && r0 === r1) break;
      const e2 = 2 * err;
      if (e2 > -dr) {
        err -= dr;
        c0 += sc;
      }
      if (e2 < dc) {
        err += dc;
        r0 += sr;
      }
    }

    return ids;
  }

  return getInterpolatedPinIds(board, startPin, endPin);
}

/**
 * Calcula los pivotes de un rectángulo delimitado por dos pivotes opuestos.
 */
export function getRectanglePinIds(
  board: BoardSpec,
  startPin: Pin,
  endPin: Pin,
  filled = false,
): string[] {
  const minX = Math.min(startPin.x, endPin.x);
  const maxX = Math.max(startPin.x, endPin.x);
  const minY = Math.min(startPin.y, endPin.y);
  const maxY = Math.max(startPin.y, endPin.y);

  const edgeTol = 0.48;
  const ids: string[] = [];

  for (const pin of board.pins) {
    if (
      pin.x < minX - edgeTol ||
      pin.x > maxX + edgeTol ||
      pin.y < minY - edgeTol ||
      pin.y > maxY + edgeTol
    ) {
      continue;
    }

    if (filled) {
      ids.push(pin.id);
    } else {
      const onVerticalEdge = Math.abs(pin.x - minX) <= edgeTol || Math.abs(pin.x - maxX) <= edgeTol;
      const onHorizontalEdge =
        Math.abs(pin.y - minY) <= edgeTol || Math.abs(pin.y - maxY) <= edgeTol;
      if (onVerticalEdge || onHorizontalEdge) {
        ids.push(pin.id);
      }
    }
  }

  return ids;
}

/**
 * Calcula los pivotes de un círculo con centro en `startPin` y radio hasta `endPin`.
 */
export function getCirclePinIds(
  board: BoardSpec,
  startPin: Pin,
  endPin: Pin,
  filled = false,
): string[] {
  const radius = Math.hypot(endPin.x - startPin.x, endPin.y - startPin.y);
  if (radius < 0.5) {
    return [startPin.id];
  }

  const ids: string[] = [];
  for (const pin of board.pins) {
    const dist = Math.hypot(pin.x - startPin.x, pin.y - startPin.y);
    if (filled) {
      if (dist <= radius + 0.35) {
        ids.push(pin.id);
      }
    } else {
      if (Math.abs(dist - radius) <= 0.5) {
        ids.push(pin.id);
      }
    }
  }

  return ids;
}

export function getShapePinIds(
  board: BoardSpec,
  startPin: Pin,
  endPin: Pin,
  shape: 'line' | 'rectangle' | 'circle',
  filled = false,
): string[] {
  switch (shape) {
    case 'line':
      return getLinePinIds(board, startPin, endPin);
    case 'rectangle':
      return getRectanglePinIds(board, startPin, endPin, filled);
    case 'circle':
      return getCirclePinIds(board, startPin, endPin, filled);
  }
}

/**
 * Relleno por inundación (flood fill) basado en el grafo `neighbors` de la base.
 * Funciona de forma uniforme en placas cuadradas, hexagonales, circulares y siluetas.
 */
export function floodFillPinIds(
  board: BoardSpec,
  beads: BeadMap,
  startPinId: string,
  targetColorId: string | null,
): string[] {
  if (!board.pinById.has(startPinId)) {
    return [];
  }

  const sourceColor = beads[startPinId] ?? null;
  if (sourceColor === targetColorId) {
    return [];
  }

  const visited = new Set<string>([startPinId]);
  const result: string[] = [];
  const queue: string[] = [startPinId];
  let head = 0;

  while (head < queue.length) {
    const currentId = queue[head++];
    result.push(currentId);
    const pin = board.pinById.get(currentId);
    if (!pin) continue;

    for (const neighborId of pin.neighbors) {
      if (visited.has(neighborId)) continue;
      const neighborColor = beads[neighborId] ?? null;
      if (neighborColor === sourceColor) {
        visited.add(neighborId);
        queue.push(neighborId);
      }
    }
  }

  return result;
}

/**
 * Adapta y centra un dibujo existente al cambiar a una base nueva,
 * proyectando cada cuenta según su posición relativa al centro de la placa.
 */
export function adaptDrawingToBoard(
  oldBoard: BoardSpec,
  oldBeads: BeadMap,
  newBoard: BoardSpec,
): Record<string, string> {
  const adapted: Record<string, string> = {};
  const bothRectangular =
    oldBoard.cols !== undefined &&
    oldBoard.rows !== undefined &&
    newBoard.cols !== undefined &&
    newBoard.rows !== undefined;

  const dx = bothRectangular
    ? Math.round(newBoard.bounds.centerX - oldBoard.bounds.centerX)
    : newBoard.bounds.centerX - oldBoard.bounds.centerX;
  const dy = bothRectangular
    ? Math.round(newBoard.bounds.centerY - oldBoard.bounds.centerY)
    : newBoard.bounds.centerY - oldBoard.bounds.centerY;

  for (const [pinId, colorId] of Object.entries(oldBeads)) {
    const oldPin = oldBoard.pinById.get(pinId);
    if (!oldPin) continue;
    const target = hitTest(newBoard, oldPin.x + dx, oldPin.y + dy, 0.55);
    if (target && !(target.id in adapted)) {
      adapted[target.id] = colorId;
    }
  }

  return adapted;
}

/**
 * Desplaza todo el diseño `(dx, dy)` en unidades de pivote sobre la placa actual.
 * En placas cuadradas desplaza exactamente por columna/fila; en hexagonales/circulares
 * proyecta al pivote físico más cercano.
 */
export function shiftBeadsOnBoard(
  board: BoardSpec,
  beads: BeadMap,
  dx: number,
  dy: number,
): Record<string, string> {
  if (dx === 0 && dy === 0) {
    return { ...beads };
  }

  const isRectangular = board.cols !== undefined && board.rows !== undefined;
  const shiftX = isRectangular ? Math.round(dx) : dx;
  const shiftY = isRectangular ? Math.round(dy) : dy;
  if (shiftX === 0 && shiftY === 0) {
    return { ...beads };
  }

  const shifted: Record<string, string> = {};
  for (const [pinId, colorId] of Object.entries(beads)) {
    const pin = board.pinById.get(pinId);
    if (!pin) continue;

    if (isRectangular && pin.col !== undefined && pin.row !== undefined) {
      const targetId = `${pin.col + shiftX},${pin.row + shiftY}`;
      if (board.pinById.has(targetId)) {
        shifted[targetId] = colorId;
      }
    } else {
      const target = hitTest(board, pin.x + shiftX, pin.y + shiftY, 0.55);
      if (target && !(target.id in shifted)) {
        shifted[target.id] = colorId;
      }
    }
  }

  return shifted;
}

/**
 * Centra automáticamente todo el diseño pintado respecto al centro geométrico de la placa.
 */
export function centerBeadsOnBoard(board: BoardSpec, beads: BeadMap): Record<string, string> {
  const entries = Object.entries(beads);
  if (entries.length === 0) return {};

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const [pinId] of entries) {
    const pin = board.pinById.get(pinId);
    if (!pin) continue;
    if (pin.x < minX) minX = pin.x;
    if (pin.x > maxX) maxX = pin.x;
    if (pin.y < minY) minY = pin.y;
    if (pin.y > maxY) maxY = pin.y;
  }

  if (!Number.isFinite(minX)) return { ...beads };

  const drawingCenterX = (minX + maxX) / 2;
  const drawingCenterY = (minY + maxY) / 2;
  const dx = board.bounds.centerX - drawingCenterX;
  const dy = board.bounds.centerY - drawingCenterY;

  return shiftBeadsOnBoard(board, beads, dx, dy);
}

/**
 * Voltea todo el diseño horizontal o verticalmente.
 * En placas rectangulares voltea in situ respecto al propio dibujo; en hexagonales/circulares
 * refleja respecto al eje de simetría de la placa para mantener la alineación exacta.
 */
export function flipBeadsOnBoard(
  board: BoardSpec,
  beads: BeadMap,
  axis: 'horizontal' | 'vertical',
): Record<string, string> {
  const entries = Object.entries(beads);
  if (entries.length === 0) return {};

  const isRectangular = board.cols !== undefined && board.rows !== undefined;

  if (isRectangular) {
    let minCol = Infinity;
    let maxCol = -Infinity;
    let minRow = Infinity;
    let maxRow = -Infinity;
    for (const [pinId] of entries) {
      const pin = board.pinById.get(pinId);
      if (!pin || pin.col === undefined || pin.row === undefined) continue;
      if (pin.col < minCol) minCol = pin.col;
      if (pin.col > maxCol) maxCol = pin.col;
      if (pin.row < minRow) minRow = pin.row;
      if (pin.row > maxRow) maxRow = pin.row;
    }
    if (!Number.isFinite(minCol)) return { ...beads };

    const sumCol = minCol + maxCol;
    const sumRow = minRow + maxRow;
    const flipped: Record<string, string> = {};
    for (const [pinId, colorId] of entries) {
      const pin = board.pinById.get(pinId);
      if (!pin || pin.col === undefined || pin.row === undefined) continue;
      const nextCol = axis === 'horizontal' ? sumCol - pin.col : pin.col;
      const nextRow = axis === 'vertical' ? sumRow - pin.row : pin.row;
      const targetId = `${nextCol},${nextRow}`;
      if (board.pinById.has(targetId)) {
        flipped[targetId] = colorId;
      }
    }
    return flipped;
  }

  const { centerX, centerY } = board.bounds;
  const flipped: Record<string, string> = {};
  for (const [pinId, colorId] of entries) {
    const pin = board.pinById.get(pinId);
    if (!pin) continue;
    const nx = axis === 'horizontal' ? 2 * centerX - pin.x : pin.x;
    const ny = axis === 'vertical' ? 2 * centerY - pin.y : pin.y;
    const target = hitTest(board, nx, ny, 0.55);
    if (target && !(target.id in flipped)) {
      flipped[target.id] = colorId;
    }
  }
  return flipped;
}

/**
 * Rota todo el diseño 90° en sentido horario o antihorario respecto al centro de la placa.
 */
export function rotateBeadsOnBoard(
  board: BoardSpec,
  beads: BeadMap,
  direction: 'cw' | 'ccw' = 'cw',
): Record<string, string> {
  const entries = Object.entries(beads);
  if (entries.length === 0) return {};

  const { centerX, centerY } = board.bounds;
  const isRectangular = board.cols !== undefined && board.rows !== undefined;
  const rotated: Record<string, string> = {};

  for (const [pinId, colorId] of entries) {
    const pin = board.pinById.get(pinId);
    if (!pin) continue;
    const dx = pin.x - centerX;
    const dy = pin.y - centerY;
    // En coordenadas de pantalla (Y hacia abajo), 90° horario es (dx, dy) -> (-dy, dx)
    const rx = direction === 'cw' ? centerX - dy : centerX + dy;
    const ry = direction === 'cw' ? centerY + dx : centerY - dx;

    if (isRectangular) {
      const targetId = `${Math.round(rx)},${Math.round(ry)}`;
      if (board.pinById.has(targetId) && !(targetId in rotated)) {
        rotated[targetId] = colorId;
      }
    } else {
      const target = hitTest(board, rx, ry, 0.55);
      if (target && !(target.id in rotated)) {
        rotated[target.id] = colorId;
      }
    }
  }

  return rotated;
}

export interface BeadConnectivityReport {
  /** Número total de piezas independientes conectadas entre sí (0 vacía, 1 todo unido). */
  readonly componentCount: number;
  /** Cuentas totalmente aisladas (0 vecinas pintadas): se soltarán seguro al planchar. */
  readonly isolatedPinIds: readonly string[];
  /** Cuentas en piezas secundarias separadas del cuerpo principal. */
  readonly detachedPinIds: readonly string[];
  /** Unión de todas las cuentas que conviene revisar antes de planchar. */
  readonly warningPinIds: readonly string[];
}

/**
 * Analiza si todas las cuentas pintadas forman una sola pieza conexa sobre el grafo
 * `neighbors` de la base, o si hay cuentas sueltas / islas separadas que se soltarían al planchar.
 */
export function analyzeBeadConnectivity(board: BoardSpec, beads: BeadMap): BeadConnectivityReport {
  const paintedIds = Object.keys(beads).filter((id) => board.pinById.has(id));
  if (paintedIds.length === 0) {
    return {
      componentCount: 0,
      isolatedPinIds: [],
      detachedPinIds: [],
      warningPinIds: [],
    };
  }

  const paintedSet = new Set(paintedIds);
  const visited = new Set<string>();
  const components: string[][] = [];

  for (const startId of paintedIds) {
    if (visited.has(startId)) continue;
    const comp: string[] = [];
    const queue: string[] = [startId];
    visited.add(startId);
    let head = 0;

    while (head < queue.length) {
      const currentId = queue[head++];
      comp.push(currentId);
      const pin = board.pinById.get(currentId);
      if (!pin) continue;
      for (const neighborId of pin.neighbors) {
        if (paintedSet.has(neighborId) && !visited.has(neighborId)) {
          visited.add(neighborId);
          queue.push(neighborId);
        }
      }
    }
    components.push(comp);
  }

  if (components.length <= 1) {
    return {
      componentCount: components.length,
      isolatedPinIds: [],
      detachedPinIds: [],
      warningPinIds: [],
    };
  }

  // Sort components descending so index 0 is the main connected body
  components.sort((a, b) => b.length - a.length);

  const isolatedPinIds: string[] = [];
  for (const comp of components) {
    if (comp.length === 1) {
      isolatedPinIds.push(comp[0]);
    }
  }

  const detachedPinIds: string[] = [];
  for (let i = 1; i < components.length; i++) {
    for (const id of components[i]) {
      detachedPinIds.push(id);
    }
  }

  const warningSet = new Set<string>([...isolatedPinIds, ...detachedPinIds]);

  return {
    componentCount: components.length,
    isolatedPinIds,
    detachedPinIds,
    warningPinIds: Array.from(warningSet),
  };
}

export interface DesignBounds {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
  readonly width: number;
  readonly height: number;
  readonly centerX: number;
  readonly centerY: number;
  readonly count: number;
}

export type ResizeDesignMode = 'dominant' | 'nearest';

export interface ResizeDesignOptions {
  /** Nuevo ancho deseado en cuentas (si se omite, se calcula desde scale o targetHeight). */
  readonly targetWidth?: number;
  /** Nuevo alto deseado en cuentas (si se omite, se calcula desde scale o targetWidth). */
  readonly targetHeight?: number;
  /** Factor de escala uniforme (ej. 0.7 = 70 %). Se usa si no se pasa targetWidth/targetHeight. */
  readonly scale?: number;
  /** Centrar el resultado en el centro de la placa (por defecto true). */
  readonly centerOnBoard?: boolean;
  /** 'dominant' preserva bordes y color predominante al reducir; 'nearest' muestreo exacto. */
  readonly mode?: ResizeDesignMode;
  /** Mapa opcional colorId -> hex para dar prioridad suave a contornos/ojos oscuros al reducir. */
  readonly colorHexMap?: ReadonlyMap<string, string>;
}

export interface ResizeDesignResult {
  readonly beads: Record<string, string>;
  readonly originalBeads: number;
  readonly totalBeads: number;
  /** Cuentas ahorradas (positivo = ahorro, negativo = ampliación). */
  readonly savedBeads: number;
  /** Porcentaje de ahorro redondeado (ej. 45 = 45 % menos cuentas). */
  readonly savedPercent: number;
  readonly width: number;
  readonly height: number;
}

/**
 * Calcula la caja delimitadora física (en cuentas) del dibujo actual sobre la placa.
 */
export function getBeadsBounds(board: BoardSpec, beads: BeadMap): DesignBounds | null {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let count = 0;

  for (const pinId of Object.keys(beads)) {
    const pin = board.pinById.get(pinId);
    if (!pin) continue;
    if (pin.x < minX) minX = pin.x;
    if (pin.x > maxX) maxX = pin.x;
    if (pin.y < minY) minY = pin.y;
    if (pin.y > maxY) maxY = pin.y;
    count++;
  }

  if (count === 0) return null;

  return {
    minX,
    maxX,
    minY,
    maxY,
    width: Math.max(1, Math.round(maxX - minX) + 1),
    height: Math.max(1, Math.round(maxY - minY) + 1),
    centerX: (minX + maxX) / 2,
    centerY: (minY + maxY) / 2,
    count,
  };
}

function isDarkHex(hex: string | undefined): boolean {
  if (!hex || hex.length < 7) return false;
  const clean = hex.replace('#', '');
  const val = Number.parseInt(clean, 16);
  if (Number.isNaN(val)) return false;
  const r = (val >> 16) & 255;
  const g = (val >> 8) & 255;
  const b = val & 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 85;
}

/**
 * Redimensiona (reduce para ahorrar abalorios o amplía) el diseño actual sobre la placa.
 * Funciona de forma uniforme en placas cuadradas, multi-placa, hexagonales, circulares y siluetas.
 */
export function resizeBeadsOnBoard(
  board: BoardSpec,
  beads: BeadMap,
  options: ResizeDesignOptions = {},
): ResizeDesignResult {
  const srcBounds = getBeadsBounds(board, beads);
  if (!srcBounds) {
    return {
      beads: {},
      originalBeads: 0,
      totalBeads: 0,
      savedBeads: 0,
      savedPercent: 0,
      width: 0,
      height: 0,
    };
  }

  const srcW = srcBounds.maxX - srcBounds.minX + 1;
  const srcH = srcBounds.maxY - srcBounds.minY + 1;

  const baseScale = Math.max(0.15, Math.min(3, options.scale ?? 1));
  const targetW = Math.max(
    1,
    Math.min(board.bounds.width, options.targetWidth ?? Math.round(srcW * baseScale)),
  );
  const targetH = Math.max(
    1,
    Math.min(board.bounds.height, options.targetHeight ?? Math.round(srcH * baseScale)),
  );

  const scaleX = targetW / srcW;
  const scaleY = targetH / srcH;
  const centerOnBoard = options.centerOnBoard ?? true;
  const mode = options.mode ?? 'dominant';
  const colorHexMap = options.colorHexMap;

  // Identity shortcut when dimensions did not change
  if (Math.abs(targetW - srcW) < 0.01 && Math.abs(targetH - srcH) < 0.01) {
    const identical = centerOnBoard ? centerBeadsOnBoard(board, beads) : { ...beads };
    const total = Object.keys(identical).length;
    const outBounds = getBeadsBounds(board, identical);
    return {
      beads: identical,
      originalBeads: srcBounds.count,
      totalBeads: total,
      savedBeads: srcBounds.count - total,
      savedPercent:
        srcBounds.count > 0 ? Math.round(((srcBounds.count - total) / srcBounds.count) * 100) : 0,
      width: outBounds?.width ?? 0,
      height: outBounds?.height ?? 0,
    };
  }

  const isRectangular = board.cols !== undefined && board.rows !== undefined;

  // Desired center in board coordinates, clamped so the resized design stays inside board bounds
  let destCenterX = centerOnBoard ? board.bounds.centerX : srcBounds.centerX;
  let destCenterY = centerOnBoard ? board.bounds.centerY : srcBounds.centerY;

  const halfTargetW = (targetW - 1) / 2;
  const halfTargetH = (targetH - 1) / 2;
  destCenterX = Math.max(
    board.bounds.minX + halfTargetW,
    Math.min(board.bounds.maxX - halfTargetW, destCenterX),
  );
  destCenterY = Math.max(
    board.bounds.minY + halfTargetH,
    Math.min(board.bounds.maxY - halfTargetH, destCenterY),
  );

  if (isRectangular) {
    // Snap integer start corner so rectangular grid pins align symmetrically without 0.5-pin jitter
    const startCol = Math.max(
      0,
      Math.min(Math.round(board.bounds.maxX - targetW + 1), Math.round(destCenterX - halfTargetW)),
    );
    const startRow = Math.max(
      0,
      Math.min(Math.round(board.bounds.maxY - targetH + 1), Math.round(destCenterY - halfTargetH)),
    );
    destCenterX = startCol + halfTargetW;
    destCenterY = startRow + halfTargetH;
  }

  const destMinX = destCenterX - targetW / 2;
  const destMaxX = destCenterX + targetW / 2;
  const destMinY = destCenterY - targetH / 2;
  const destMaxY = destCenterY + targetH / 2;

  const isShrinking = scaleX < 0.99 || scaleY < 0.99;

  // Pre-collect source pins inside design bbox for fast windowed voting when shrinking
  const srcRegionPins: Array<{ x: number; y: number; colorId: string | null }> = [];
  if (isShrinking && mode === 'dominant') {
    for (const pin of board.pins) {
      if (
        pin.x >= srcBounds.minX - 0.5 &&
        pin.x <= srcBounds.maxX + 0.5 &&
        pin.y >= srcBounds.minY - 0.5 &&
        pin.y <= srcBounds.maxY + 0.5
      ) {
        srcRegionPins.push({ x: pin.x, y: pin.y, colorId: beads[pin.id] ?? null });
      }
    }
  }

  const nextBeads: Record<string, string> = {};
  const halfCellX = Math.max(0.55, 0.55 / scaleX);
  const halfCellY = Math.max(0.55, 0.55 / scaleY);

  for (const pin of board.pins) {
    if (pin.x < destMinX || pin.x > destMaxX || pin.y < destMinY || pin.y > destMaxY) {
      continue;
    }

    const srcX = srcBounds.centerX + (pin.x - destCenterX) / scaleX;
    const srcY = srcBounds.centerY + (pin.y - destCenterY) / scaleY;

    if (
      srcX < srcBounds.minX - 0.5 ||
      srcX > srcBounds.maxX + 0.5 ||
      srcY < srcBounds.minY - 0.5 ||
      srcY > srcBounds.maxY + 0.5
    ) {
      continue;
    }

    if (!isShrinking || mode === 'nearest') {
      const sourcePin = hitTest(board, srcX, srcY, 0.62);
      if (sourcePin) {
        const colorId = beads[sourcePin.id];
        if (colorId) {
          nextBeads[pin.id] = colorId;
        }
      }
      continue;
    }

    // Dominant weighted voting over source footprint when shrinking
    let totalWeight = 0;
    let paintedWeight = 0;
    const colorWeights = new Map<string, number>();

    for (const sp of srcRegionPins) {
      const dx = Math.abs(sp.x - srcX);
      const dy = Math.abs(sp.y - srcY);
      if (dx > halfCellX || dy > halfCellY) continue;
      const dist = Math.hypot(dx / halfCellX, dy / halfCellY);
      const w = 1 / (0.35 + dist);
      totalWeight += w;
      if (sp.colorId) {
        paintedWeight += w;
        colorWeights.set(sp.colorId, (colorWeights.get(sp.colorId) ?? 0) + w);
      }
    }

    if (totalWeight === 0 || paintedWeight / totalWeight < 0.34) {
      continue;
    }

    // Preserve dark outline/eye accents when they occupy a meaningful share (>= 30%) of painted weight
    let chosenColor: string | null = null;
    if (colorHexMap) {
      let bestDarkColor: string | null = null;
      let bestDarkWeight = 0;
      for (const [cId, w] of colorWeights.entries()) {
        if (w / paintedWeight >= 0.3 && isDarkHex(colorHexMap.get(cId)) && w > bestDarkWeight) {
          bestDarkWeight = w;
          bestDarkColor = cId;
        }
      }
      if (bestDarkColor) {
        chosenColor = bestDarkColor;
      }
    }

    if (!chosenColor) {
      let bestW = -1;
      for (const [cId, w] of colorWeights.entries()) {
        if (w > bestW) {
          bestW = w;
          chosenColor = cId;
        }
      }
    }

    if (chosenColor) {
      nextBeads[pin.id] = chosenColor;
    }
  }

  const totalBeads = Object.keys(nextBeads).length;
  const savedBeads = srcBounds.count - totalBeads;
  const savedPercent = srcBounds.count > 0 ? Math.round((savedBeads / srcBounds.count) * 100) : 0;
  const outBounds = getBeadsBounds(board, nextBeads);

  return {
    beads: nextBeads,
    originalBeads: srcBounds.count,
    totalBeads,
    savedBeads,
    savedPercent,
    width: outBounds?.width ?? 0,
    height: outBounds?.height ?? 0,
  };
}
