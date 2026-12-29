import type { BoardSpec } from './types';

export interface RoundedPolygonVertex {
  readonly x: number;
  readonly y: number;
  /** Corner rounding radius in normalized bead diameters. */
  readonly radius: number;
}

const SHAPED_BOARD_MARGIN = 0.72;

function buildHeartOutline(board: BoardSpec): readonly RoundedPolygonVertex[] {
  const { minX, maxX, minY, maxY, centerX: cx } = board.bounds;

  let leftTopMinX = Infinity;
  let leftTopMaxX = -Infinity;
  let rightTopMinX = Infinity;
  let rightTopMaxX = -Infinity;
  let sideMinY = Infinity;
  let sideMaxY = -Infinity;
  let cleftY = Infinity;

  for (const pin of board.pins) {
    if (Math.abs(pin.y - minY) < 0.01) {
      if (pin.x < cx) {
        if (pin.x < leftTopMinX) leftTopMinX = pin.x;
        if (pin.x > leftTopMaxX) leftTopMaxX = pin.x;
      } else if (pin.x > cx) {
        if (pin.x < rightTopMinX) rightTopMinX = pin.x;
        if (pin.x > rightTopMaxX) rightTopMaxX = pin.x;
      }
    }
    if (Math.abs(pin.x - minX) < 0.01) {
      if (pin.y < sideMinY) sideMinY = pin.y;
      if (pin.y > sideMaxY) sideMaxY = pin.y;
    }
    if (Math.abs(pin.x - cx) < 0.01 && pin.y < cleftY) {
      cleftY = pin.y;
    }
  }

  const p = SHAPED_BOARD_MARGIN;
  const d = p * Math.SQRT2;
  const t = d - p;
  const lobeRadius = Math.min(2.2, Math.max(1.1, (rightTopMaxX - rightTopMinX) * 0.65));

  return [
    { x: cx, y: cleftY - d, radius: 0.25 },
    { x: rightTopMinX - t, y: minY - p, radius: lobeRadius },
    { x: rightTopMaxX + t, y: minY - p, radius: lobeRadius },
    { x: maxX + p, y: sideMinY - t, radius: lobeRadius },
    { x: maxX + p, y: sideMaxY + t, radius: 0.9 },
    { x: cx, y: maxY + d, radius: 0.55 },
    { x: minX - p, y: sideMaxY + t, radius: 0.9 },
    { x: minX - p, y: sideMinY - t, radius: lobeRadius },
    { x: leftTopMinX - t, y: minY - p, radius: lobeRadius },
    { x: leftTopMaxX + t, y: minY - p, radius: lobeRadius },
  ];
}

function buildStarOutline(board: BoardSpec): readonly RoundedPolygonVertex[] {
  const { centerX: cx, centerY: cy, minY, maxY } = board.bounds;
  const innerRadius = (maxY - minY) / (2 * Math.sqrt(3));
  const p = SHAPED_BOARD_MARGIN;

  const outerTipR = innerRadius * Math.sqrt(3) + 2 * p;
  const innerValleyR = innerRadius + (2 / Math.sqrt(3)) * p;

  const vertices: RoundedPolygonVertex[] = [];
  for (let i = 0; i < 12; i++) {
    const angle = -Math.PI / 2 + (i * Math.PI) / 6;
    const isOuterTip = i % 2 === 0;
    const r = isOuterTip ? outerTipR : innerValleyR;
    vertices.push({
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
      radius: isOuterTip ? 0.5 : 0.25,
    });
  }

  return vertices;
}

/**
 * Devuelve el contorno poligonal redondeado (en coordenadas normalizadas de placa)
 * para placas con silueta temática (corazón o estrella), o `null` para cuadradas/hex/círculo.
 */
export function getShapedBoardOutline(board: BoardSpec): readonly RoundedPolygonVertex[] | null {
  switch (board.config.kind) {
    case 'heart-small':
    case 'heart-large':
      return buildHeartOutline(board);
    case 'star-small':
    case 'star-large':
      return buildStarOutline(board);
    default:
      return null;
  }
}
