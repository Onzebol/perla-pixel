import { getShapedBoardOutline, type BoardSpec, type Pin } from '../domain/boards';
import { getContrastInk, type BeadColor } from '../domain/color';
import type { BeadMap, BoardBaseTheme, SymmetryMode, ViewMode } from '../domain/drawing';
import { screenToWorld, worldToScreen, type Camera } from './camera';

export interface TracingLayerOptions {
  readonly element: HTMLImageElement;
  readonly centerX: number;
  readonly centerY: number;
  readonly width: number;
  readonly height: number;
  readonly rotationDeg: number;
  readonly flipX: boolean;
  readonly opacity: number;
  readonly isAdjusting: boolean;
}

export interface RenderBoardOptions {
  readonly board: BoardSpec;
  readonly beads: BeadMap;
  readonly palette: ReadonlyMap<string, BeadColor>;
  readonly camera: Camera;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly viewMode: ViewMode;
  readonly boardTheme?: BoardBaseTheme;
  readonly showSymbols: boolean;
  readonly showGuides?: boolean;
  readonly symmetry: SymmetryMode;
  readonly hoverPins?: readonly Pin[];
  readonly previewPinIds?: readonly string[];
  readonly previewColorHex?: string | null;
  readonly isEraserActive?: boolean;
  /** Cuando está activo (modo montaje), destaca este color y atenúa el resto. */
  readonly highlightedColorId?: string | null;
  /** Cuentas sueltas o desconectadas a resaltar con halo de aviso antes de planchar. */
  readonly warningPinIds?: ReadonlySet<string> | null;
  /** Imagen de referencia de fondo para calcar (dibujada detrás de pivotes y cuentas). */
  readonly tracingLayer?: TracingLayerOptions | null;
}

interface BoardThemePalette {
  readonly baseFill: string;
  readonly baseStroke: string;
  readonly flatCellFill: string;
  readonly flatCellStroke: string;
  readonly pinEmptyFill: string;
  readonly pinEmptyStroke: string;
  readonly guideLine: string;
  readonly beadRimStroke: string;
}

const BOARD_THEME_PALETTES: Readonly<Record<BoardBaseTheme, BoardThemePalette>> = {
  light: {
    baseFill: '#FBFDFE',
    baseStroke: '#CBD5E1',
    flatCellFill: '#F1F5F9',
    flatCellStroke: '#DCE4EE',
    pinEmptyFill: '#DCE4EE',
    pinEmptyStroke: '#B6C3D4',
    guideLine: 'rgba(15, 118, 110, 0.24)',
    beadRimStroke: 'rgba(15, 23, 42, 0.18)',
  },
  neutral: {
    baseFill: '#CFD8E3',
    baseStroke: '#94A3B8',
    flatCellFill: '#C2CDD9',
    flatCellStroke: '#A5B4C6',
    pinEmptyFill: '#ABB8C8',
    pinEmptyStroke: '#8494A7',
    guideLine: 'rgba(15, 118, 110, 0.32)',
    beadRimStroke: 'rgba(15, 23, 42, 0.22)',
  },
  dark: {
    baseFill: '#1E293B',
    baseStroke: '#475569',
    flatCellFill: '#273549',
    flatCellStroke: '#3B4D66',
    pinEmptyFill: '#334155',
    pinEmptyStroke: '#526580',
    guideLine: 'rgba(45, 212, 191, 0.34)',
    beadRimStroke: 'rgba(255, 255, 255, 0.22)',
  },
  wood: {
    baseFill: '#D9B99B',
    baseStroke: '#A47E5C',
    flatCellFill: '#CFA986',
    flatCellStroke: '#B48B66',
    pinEmptyFill: '#C09A76',
    pinEmptyStroke: '#946F4E',
    guideLine: 'rgba(124, 45, 18, 0.28)',
    beadRimStroke: 'rgba(15, 23, 42, 0.22)',
  },
};

const MULTI_PLATE_GUIDE_COLOR = '#0F766E';
const SYMMETRY_AXIS_COLOR = 'rgba(15, 118, 110, 0.55)';

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function traceRoundedPolygonPath(
  ctx: CanvasRenderingContext2D,
  vertices: ReadonlyArray<{ readonly x: number; readonly y: number; readonly radiusPx: number }>,
) {
  const n = vertices.length;
  if (n < 3) return;
  const last = vertices[n - 1];
  const first = vertices[0];

  ctx.beginPath();
  ctx.moveTo((last.x + first.x) / 2, (last.y + first.y) / 2);

  for (let i = 0; i < n; i++) {
    const prev = vertices[(i - 1 + n) % n];
    const curr = vertices[i];
    const next = vertices[(i + 1) % n];
    const dPrev = Math.hypot(curr.x - prev.x, curr.y - prev.y);
    const dNext = Math.hypot(next.x - curr.x, next.y - curr.y);
    const maxR = Math.min(dPrev, dNext) * 0.45;
    const r = Math.min(curr.radiusPx, maxR);
    if (r > 0.5) {
      ctx.arcTo(curr.x, curr.y, next.x, next.y, r);
    } else {
      ctx.lineTo(curr.x, curr.y);
    }
  }

  ctx.closePath();
}

function drawOrganicShapedBackdrop(
  ctx: CanvasRenderingContext2D,
  board: BoardSpec,
  camera: Camera,
  theme: BoardThemePalette,
) {
  const padRadiusPx = 0.78 * camera.scale;
  const drawnEdges = new Set<string>();

  ctx.beginPath();
  for (const pin of board.pins) {
    const a = worldToScreen(camera, pin.x, pin.y);
    // Zero-length segment draws a rounded disk cap around isolated/tip pins
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(a.x + 0.01, a.y);

    for (const neighborId of pin.neighbors) {
      const edgeKey = pin.id < neighborId ? `${pin.id}|${neighborId}` : `${neighborId}|${pin.id}`;
      if (drawnEdges.has(edgeKey)) continue;
      drawnEdges.add(edgeKey);
      const neighbor = board.pinById.get(neighborId);
      if (!neighbor) continue;
      const b = worldToScreen(camera, neighbor.x, neighbor.y);
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
    }
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Pass 1: outer rim + soft drop shadow
  ctx.strokeStyle = theme.baseStroke;
  ctx.lineWidth = padRadiusPx * 2 + 3;
  ctx.stroke();

  // Pass 2: seamless plastic base interior covering inner seams
  ctx.shadowColor = 'transparent';
  ctx.strokeStyle = theme.baseFill;
  ctx.lineWidth = padRadiusPx * 2;
  ctx.stroke();
}

function drawBoardBackdrop(
  ctx: CanvasRenderingContext2D,
  board: BoardSpec,
  camera: Camera,
  theme: BoardThemePalette,
) {
  const { bounds } = board;
  const pad = 0.68;
  const topLeft = worldToScreen(camera, bounds.minX - pad, bounds.minY - pad);
  const bottomRight = worldToScreen(camera, bounds.maxX + pad, bounds.maxY + pad);
  const w = bottomRight.x - topLeft.x;
  const h = bottomRight.y - topLeft.y;

  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.12)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = theme.baseFill;
  ctx.strokeStyle = theme.baseStroke;
  ctx.lineWidth = 1.5;

  const shapedOutline = getShapedBoardOutline(board);
  if (shapedOutline) {
    const screenVerts = shapedOutline.map((v) => {
      const pt = worldToScreen(camera, v.x, v.y);
      return { x: pt.x, y: pt.y, radiusPx: v.radius * camera.scale };
    });
    traceRoundedPolygonPath(ctx, screenVerts);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.stroke();
  } else if (board.geometry === 'shaped') {
    drawOrganicShapedBackdrop(ctx, board, camera, theme);
  } else if (board.geometry === 'circle') {
    const center = worldToScreen(camera, bounds.centerX, bounds.centerY);
    const radius = (bounds.width / 2 + 0.35) * camera.scale;
    ctx.beginPath();
    ctx.arc(center.x, center.y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.stroke();
  } else if (board.geometry === 'hex') {
    const center = worldToScreen(camera, bounds.centerX, bounds.centerY);
    const rOuter = (bounds.width / 2 + 0.45) * camera.scale;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI / 3) * i;
      const vx = center.x + rOuter * Math.cos(angle);
      const vy = center.y + rOuter * Math.sin(angle);
      if (i === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.stroke();
  } else {
    const cornerRadius = Math.min(20, Math.max(8, camera.scale * 0.45));
    drawRoundedRectPath(ctx, topLeft.x, topLeft.y, w, h, cornerRadius);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.stroke();
  }

  ctx.restore();
}

function drawCoordinateGuideLines(
  ctx: CanvasRenderingContext2D,
  board: BoardSpec,
  camera: Camera,
  theme: BoardThemePalette,
) {
  const { bounds } = board;
  ctx.save();
  ctx.strokeStyle = theme.guideLine;
  ctx.lineWidth = 1;

  if (board.cols !== undefined && board.rows !== undefined) {
    const topY = worldToScreen(camera, 0, bounds.minY - 0.5).y;
    const bottomY = worldToScreen(camera, 0, bounds.maxY + 0.5).y;
    const leftX = worldToScreen(camera, bounds.minX - 0.5, 0).x;
    const rightX = worldToScreen(camera, bounds.maxX + 0.5, 0).x;

    for (let col = 5; col < board.cols; col += 5) {
      if (board.plateSize && col % board.plateSize === 0) continue;
      const sx = worldToScreen(camera, col - 0.5, 0).x;
      ctx.beginPath();
      ctx.moveTo(sx, topY);
      ctx.lineTo(sx, bottomY);
      ctx.stroke();
    }

    for (let row = 5; row < board.rows; row += 5) {
      if (board.plateSize && row % board.plateSize === 0) continue;
      const sy = worldToScreen(camera, 0, row - 0.5).y;
      ctx.beginPath();
      ctx.moveTo(leftX, sy);
      ctx.lineTo(rightX, sy);
      ctx.stroke();
    }
  } else if (board.geometry === 'circle') {
    const center = worldToScreen(camera, bounds.centerX, bounds.centerY);
    const maxRing = Math.round(bounds.width / 2);
    for (let ring = 5; ring <= maxRing; ring += 5) {
      ctx.beginPath();
      ctx.arc(center.x, center.y, ring * camera.scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    const outerR = (maxRing + 0.35) * camera.scale;
    ctx.setLineDash([4, 4]);
    for (let i = 0; i < 3; i++) {
      const angle = (Math.PI / 3) * i;
      ctx.beginPath();
      ctx.moveTo(center.x - outerR * Math.cos(angle), center.y - outerR * Math.sin(angle));
      ctx.lineTo(center.x + outerR * Math.cos(angle), center.y + outerR * Math.sin(angle));
      ctx.stroke();
    }
    ctx.setLineDash([]);
  } else {
    // Hexagonal or star boards: subtle center crosshairs
    const center = worldToScreen(camera, bounds.centerX, bounds.centerY);
    const top = worldToScreen(camera, bounds.centerX, bounds.minY - 0.5).y;
    const bottom = worldToScreen(camera, bounds.centerX, bounds.maxY + 0.5).y;
    const left = worldToScreen(camera, bounds.minX - 0.5, bounds.centerY).x;
    const right = worldToScreen(camera, bounds.maxX + 0.5, bounds.centerY).x;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(center.x, top);
    ctx.lineTo(center.x, bottom);
    ctx.moveTo(left, center.y);
    ctx.lineTo(right, center.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();
}

function drawCoordinateLabels(ctx: CanvasRenderingContext2D, board: BoardSpec, camera: Camera) {
  const { bounds } = board;
  const scale = camera.scale;
  if (scale < 5) return;

  const fontSize = Math.max(9, Math.min(12, Math.round(scale * 0.42)));
  const step = scale >= 16 ? 1 : scale >= 8 ? 5 : 10;

  ctx.save();

  if (board.cols !== undefined && board.rows !== undefined) {
    const labelOffsetPx = Math.max(12, Math.min(20, scale * 0.95));
    const topY = worldToScreen(camera, 0, bounds.minY - 0.68).y - labelOffsetPx * 0.45;
    const leftX = worldToScreen(camera, bounds.minX - 0.68, 0).x - labelOffsetPx * 0.45;

    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    for (let col = 0; col < board.cols; col++) {
      const num = col + 1;
      const isMajor = num % 5 === 0;
      if (step > 1 && num !== 1 && num % step !== 0) continue;
      const sx = worldToScreen(camera, col, 0).x;
      ctx.font = `${isMajor ? 700 : 500} ${fontSize}px system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = isMajor ? '#0F766E' : '#64748B';
      ctx.fillText(String(num), sx, topY);
    }

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let row = 0; row < board.rows; row++) {
      const num = row + 1;
      const isMajor = num % 5 === 0;
      if (step > 1 && num !== 1 && num % step !== 0) continue;
      const sy = worldToScreen(camera, 0, row).y;
      ctx.font = `${isMajor ? 700 : 500} ${fontSize}px system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = isMajor ? '#0F766E' : '#64748B';
      ctx.fillText(String(num), leftX, sy);
    }
  } else if (board.geometry === 'circle') {
    const maxRing = Math.round(bounds.width / 2);
    ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let ring = 5; ring <= maxRing; ring += 5) {
      const pt = worldToScreen(camera, bounds.centerX, bounds.centerY - ring);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.strokeText(`R${ring}`, pt.x, pt.y);
      ctx.fillStyle = '#0F766E';
      ctx.fillText(`R${ring}`, pt.x, pt.y);
    }
  } else {
    // Hex / Star: label distinct horizontal rows on left border
    const uniqueYs = Array.from(new Set(board.pins.map((p) => Math.round(p.y * 1000) / 1000))).sort(
      (a, b) => a - b,
    );
    const labelOffsetPx = Math.max(12, Math.min(20, scale * 0.95));
    const leftX = worldToScreen(camera, bounds.minX - 0.85, 0).x - labelOffsetPx * 0.35;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < uniqueYs.length; i++) {
      const num = i + 1;
      const isMajor = num % 5 === 0;
      if (step > 1 && num !== 1 && num % step !== 0) continue;
      const sy = worldToScreen(camera, 0, uniqueYs[i]).y;
      ctx.font = `${isMajor ? 700 : 500} ${fontSize}px system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = isMajor ? '#0F766E' : '#64748B';
      ctx.fillText(String(num), leftX, sy);
    }
  }

  ctx.restore();
}

function drawMultiPlateGuides(ctx: CanvasRenderingContext2D, board: BoardSpec, camera: Camera) {
  if (!board.plateSize || !board.platesX || !board.platesY) return;
  if (board.platesX <= 1 && board.platesY <= 1) return;

  const { plateSize, platesX, platesY, bounds } = board;
  const top = worldToScreen(camera, bounds.minX - 0.5, bounds.minY - 0.5).y;
  const bottom = worldToScreen(camera, bounds.maxX + 0.5, bounds.maxY + 0.5).y;
  const left = worldToScreen(camera, bounds.minX - 0.5, bounds.minY - 0.5).x;
  const right = worldToScreen(camera, bounds.maxX + 0.5, bounds.maxY + 0.5).x;

  ctx.save();
  ctx.strokeStyle = MULTI_PLATE_GUIDE_COLOR;
  ctx.lineWidth = Math.max(1.5, Math.min(3, camera.scale * 0.08));
  ctx.setLineDash([6, 4]);

  for (let px = 1; px < platesX; px++) {
    const sx = worldToScreen(camera, px * plateSize - 0.5, 0).x;
    ctx.beginPath();
    ctx.moveTo(sx, top);
    ctx.lineTo(sx, bottom);
    ctx.stroke();
  }

  for (let py = 1; py < platesY; py++) {
    const sy = worldToScreen(camera, 0, py * plateSize - 0.5).y;
    ctx.beginPath();
    ctx.moveTo(left, sy);
    ctx.lineTo(right, sy);
    ctx.stroke();
  }

  ctx.setLineDash([]);

  // Subtle plate index badges when zoomed enough
  if (camera.scale >= 6) {
    ctx.font = '600 11px system-ui, -apple-system, sans-serif';
    ctx.fillStyle = 'rgba(15, 118, 110, 0.72)';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    for (let py = 0; py < platesY; py++) {
      for (let px = 0; px < platesX; px++) {
        const corner = worldToScreen(camera, px * plateSize - 0.35, py * plateSize - 0.35);
        ctx.fillText(`Placa ${px + 1}·${py + 1}`, corner.x + 4, corner.y + 3);
      }
    }
  }

  ctx.restore();
}

function drawSymmetryAxes(
  ctx: CanvasRenderingContext2D,
  board: BoardSpec,
  camera: Camera,
  symmetry: SymmetryMode,
) {
  if (symmetry === 'none') return;

  const { bounds } = board;
  const pad = 0.7;
  const topLeft = worldToScreen(camera, bounds.minX - pad, bounds.minY - pad);
  const bottomRight = worldToScreen(camera, bounds.maxX + pad, bounds.maxY + pad);
  const center = worldToScreen(camera, bounds.centerX, bounds.centerY);

  ctx.save();
  ctx.strokeStyle = SYMMETRY_AXIS_COLOR;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 5]);

  if (symmetry === 'horizontal' || symmetry === 'quad') {
    ctx.beginPath();
    ctx.moveTo(center.x, topLeft.y);
    ctx.lineTo(center.x, bottomRight.y);
    ctx.stroke();
  }

  if (symmetry === 'vertical' || symmetry === 'quad') {
    ctx.beginPath();
    ctx.moveTo(topLeft.x, center.y);
    ctx.lineTo(bottomRight.x, center.y);
    ctx.stroke();
  }

  ctx.restore();
}

function drawTracingLayer(
  ctx: CanvasRenderingContext2D,
  tracing: TracingLayerOptions,
  camera: Camera,
) {
  const center = worldToScreen(camera, tracing.centerX, tracing.centerY);
  const drawW = tracing.width * camera.scale;
  const drawH = tracing.height * camera.scale;
  if (drawW <= 0 || drawH <= 0) return;

  ctx.save();
  ctx.translate(center.x, center.y);
  if (tracing.rotationDeg !== 0) {
    ctx.rotate((tracing.rotationDeg * Math.PI) / 180);
  }
  if (tracing.flipX) {
    ctx.scale(-1, 1);
  }

  ctx.globalAlpha = tracing.opacity;
  ctx.drawImage(tracing.element, -drawW / 2, -drawH / 2, drawW, drawH);

  if (tracing.isAdjusting) {
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#0F766E';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 5]);
    ctx.strokeRect(-drawW / 2, -drawH / 2, drawW, drawH);
    ctx.setLineDash([]);

    // Corner handles to make it unmistakable that the image is movable/resizable
    const handle = 8;
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#0F766E';
    ctx.lineWidth = 2;
    const corners: ReadonlyArray<[number, number]> = [
      [-drawW / 2, -drawH / 2],
      [drawW / 2, -drawH / 2],
      [-drawW / 2, drawH / 2],
      [drawW / 2, drawH / 2],
    ];
    for (const [cx, cy] of corners) {
      ctx.beginPath();
      ctx.rect(cx - handle / 2, cy - handle / 2, handle, handle);
      ctx.fill();
      ctx.stroke();
    }
  }

  ctx.restore();
}

function drawEmptyPin(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  scale: number,
  viewMode: ViewMode,
  isRectangularGrid: boolean,
  hasTracingUnderlay: boolean,
  theme: BoardThemePalette,
) {
  if (viewMode === 'flat') {
    if (isRectangularGrid) {
      const half = scale * 0.47;
      if (!hasTracingUnderlay) {
        ctx.fillStyle = theme.flatCellFill;
        ctx.fillRect(sx - half, sy - half, half * 2, half * 2);
      }
      if (scale >= 8) {
        ctx.strokeStyle = hasTracingUnderlay ? 'rgba(15, 23, 42, 0.22)' : theme.flatCellStroke;
        ctx.lineWidth = 1;
        ctx.strokeRect(sx - half, sy - half, half * 2, half * 2);
      }
    } else {
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(1.5, scale * 0.44), 0, Math.PI * 2);
      if (!hasTracingUnderlay) {
        ctx.fillStyle = theme.flatCellFill;
        ctx.fill();
      }
      if (scale >= 8) {
        ctx.strokeStyle = hasTracingUnderlay ? 'rgba(15, 23, 42, 0.22)' : theme.flatCellStroke;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    return;
  }

  const pegRadius = Math.max(1.4, scale * 0.16);
  ctx.beginPath();
  ctx.arc(sx, sy, pegRadius, 0, Math.PI * 2);
  ctx.fillStyle = hasTracingUnderlay ? 'rgba(255, 255, 255, 0.65)' : theme.pinEmptyFill;
  ctx.fill();
  if (scale >= 12) {
    ctx.strokeStyle = hasTracingUnderlay ? 'rgba(15, 23, 42, 0.32)' : theme.pinEmptyStroke;
    ctx.lineWidth = Math.max(0.8, scale * 0.03);
    ctx.stroke();
  }
}

function drawPaintedBead(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  scale: number,
  color: BeadColor,
  viewMode: ViewMode,
  showSymbols: boolean,
  isRectangularGrid: boolean,
  theme: BoardThemePalette,
) {
  if (viewMode === 'flat') {
    ctx.fillStyle = color.hex;
    if (isRectangularGrid) {
      const half = scale * 0.475;
      ctx.fillRect(sx - half, sy - half, half * 2, half * 2);
      if (scale >= 10) {
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
        ctx.lineWidth = 1;
        ctx.strokeRect(sx - half, sy - half, half * 2, half * 2);
      }
    } else {
      const r = scale * 0.46;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
      if (scale >= 10) {
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  } else if (viewMode === 'ironed') {
    const half = scale * 0.495;
    ctx.fillStyle = color.hex;
    if (isRectangularGrid) {
      drawRoundedRectPath(ctx, sx - half, sy - half, half * 2, half * 2, scale * 0.2);
      ctx.fill();
      if (scale >= 12) {
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.12)';
        ctx.lineWidth = Math.max(0.8, scale * 0.025);
        ctx.stroke();
      }
    } else {
      ctx.beginPath();
      ctx.arc(sx, sy, half, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle melted highlight
    if (scale >= 14) {
      ctx.beginPath();
      ctx.arc(sx - scale * 0.12, sy - scale * 0.12, scale * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.fill();
    }

    // Reduced ironed center hole
    const holeR = Math.max(0.8, scale * 0.085);
    if (scale >= 10) {
      ctx.beginPath();
      ctx.arc(sx, sy, holeR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.24)';
      ctx.fill();
    }
  } else {
    // Realistic bead: cylindrical plastic ring with hollow center, specular sheen and rim shadow
    const outerR = Math.max(1.8, scale * 0.465);
    const holeR = Math.max(0.8, scale * 0.17);

    // Subtle base drop shadow
    if (scale >= 12) {
      ctx.beginPath();
      ctx.arc(sx + scale * 0.03, sy + scale * 0.045, outerR, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
      ctx.fill();
    }

    // Outer bead body
    ctx.save();
    if (color.finish === 'translucent') {
      ctx.globalAlpha *= 0.82;
    }
    ctx.beginPath();
    ctx.arc(sx, sy, outerR, 0, Math.PI * 2);
    ctx.fillStyle = color.hex;
    ctx.fill();

    if (scale >= 12) {
      // Top-left plastic highlight arc (brighter for pearl/glow finishes)
      ctx.beginPath();
      ctx.arc(sx, sy, outerR * 0.72, Math.PI * 1.05, Math.PI * 1.82);
      ctx.strokeStyle =
        color.finish === 'pearl'
          ? 'rgba(255, 255, 255, 0.58)'
          : color.finish === 'glow'
            ? 'rgba(255, 255, 240, 0.55)'
            : 'rgba(255, 255, 255, 0.34)';
      ctx.lineWidth = Math.max(1, scale * 0.09);
      ctx.lineCap = 'round';
      ctx.stroke();

      // Bottom-right depth arc
      ctx.beginPath();
      ctx.arc(sx, sy, outerR * 0.84, Math.PI * 0.08, Math.PI * 0.88);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.lineWidth = Math.max(1, scale * 0.075);
      ctx.lineCap = 'round';
      ctx.stroke();

      // Subtle outer contour so light and dark beads remain crisp against any board background
      ctx.beginPath();
      ctx.arc(sx, sy, outerR, 0, Math.PI * 2);
      ctx.strokeStyle = color.finish === 'glow' ? 'rgba(132, 204, 22, 0.45)' : theme.beadRimStroke;
      ctx.lineWidth = Math.max(0.75, scale * 0.025);
      ctx.stroke();
    }
    ctx.restore();

    // Center hole showing pegboard backing
    if (scale >= 8) {
      ctx.beginPath();
      ctx.arc(sx, sy, holeR, 0, Math.PI * 2);
      ctx.fillStyle = theme.baseFill;
      ctx.fill();
      if (scale >= 14) {
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.25)';
        ctx.lineWidth = Math.max(0.75, scale * 0.03);
        ctx.stroke();
      }
    }
  }

  if (showSymbols && scale >= 12) {
    const label = scale >= 24 ? color.code : color.symbol;
    const ink = getContrastInk(color.hex);
    const fontSize = Math.max(8, Math.min(14, Math.floor(scale * (scale >= 24 ? 0.34 : 0.42))));

    if (viewMode === 'realistic') {
      // Tiny solid pill behind text so the bead hole never cuts through the symbol
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(holeRForPill(scale), fontSize * 0.62), 0, Math.PI * 2);
      ctx.fillStyle = color.hex;
      ctx.fill();
    }

    ctx.font = `700 ${fontSize}px system-ui, -apple-system, sans-serif`;
    ctx.fillStyle = ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, sx, sy + 0.5);
  }
}

function holeRForPill(scale: number): number {
  return scale * 0.22;
}

function traceBeadOutlinePath(
  ctx: CanvasRenderingContext2D,
  sx: number,
  sy: number,
  scale: number,
  viewMode: ViewMode,
  isRectangularGrid: boolean,
  radiusFactor: number,
) {
  if (isRectangularGrid && viewMode === 'flat') {
    const half = Math.max(2, scale * radiusFactor);
    ctx.beginPath();
    ctx.rect(sx - half, sy - half, half * 2, half * 2);
  } else if (isRectangularGrid && viewMode === 'ironed') {
    const half = Math.max(2, scale * radiusFactor);
    drawRoundedRectPath(ctx, sx - half, sy - half, half * 2, half * 2, scale * 0.2);
  } else {
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(2.5, scale * radiusFactor), 0, Math.PI * 2);
  }
}

export function renderBoard(ctx: CanvasRenderingContext2D, options: RenderBoardOptions): void {
  const {
    board,
    beads,
    palette,
    camera,
    viewportWidth,
    viewportHeight,
    viewMode,
    boardTheme = 'light',
    showSymbols,
    showGuides = false,
    symmetry,
    hoverPins = [],
    previewPinIds = [],
    previewColorHex = null,
    isEraserActive = false,
    highlightedColorId = null,
    warningPinIds = null,
    tracingLayer = null,
  } = options;

  const theme = BOARD_THEME_PALETTES[boardTheme] ?? BOARD_THEME_PALETTES.light;

  ctx.clearRect(0, 0, viewportWidth, viewportHeight);

  // Pegboard tray
  drawBoardBackdrop(ctx, board, camera, theme);

  // Tracing reference image behind pegs and beads
  if (tracingLayer) {
    drawTracingLayer(ctx, tracingLayer, camera);
  }

  // Optional 5x5 coordinate grid lines behind pins
  if (showGuides) {
    drawCoordinateGuideLines(ctx, board, camera, theme);
  }

  // Visible world bounds for culling on large boards
  const topLeftWorld = screenToWorld(camera, 0, 0);
  const bottomRightWorld = screenToWorld(camera, viewportWidth, viewportHeight);
  const cullMinX = topLeftWorld.x - 1;
  const cullMaxX = bottomRightWorld.x + 1;
  const cullMinY = topLeftWorld.y - 1;
  const cullMaxY = bottomRightWorld.y + 1;

  const isRectangularGrid = board.cols !== undefined && board.rows !== undefined;
  const scale = camera.scale;

  // Draw pins and beads
  for (const pin of board.pins) {
    if (pin.x < cullMinX || pin.x > cullMaxX || pin.y < cullMinY || pin.y > cullMaxY) {
      continue;
    }

    const sx = camera.offsetX + pin.x * scale;
    const sy = camera.offsetY + pin.y * scale;
    const colorId = beads[pin.id];
    const color = colorId ? palette.get(colorId) : undefined;

    if (color) {
      const isDimmed = highlightedColorId !== null && colorId !== highlightedColorId;
      const isHighlighted = highlightedColorId !== null && colorId === highlightedColorId;

      if (isDimmed) {
        ctx.save();
        ctx.globalAlpha = 0.16;
        drawPaintedBead(ctx, sx, sy, scale, color, viewMode, false, isRectangularGrid, theme);
        ctx.restore();
      } else {
        drawPaintedBead(ctx, sx, sy, scale, color, viewMode, showSymbols, isRectangularGrid, theme);
        if (isHighlighted && scale >= 8) {
          ctx.save();
          const factor = viewMode === 'ironed' ? 0.5 : viewMode === 'flat' ? 0.48 : 0.5;
          traceBeadOutlinePath(ctx, sx, sy, scale, viewMode, isRectangularGrid, factor);
          ctx.strokeStyle = '#0F766E';
          ctx.lineWidth = Math.max(1.5, scale * 0.075);
          ctx.stroke();
          ctx.restore();
        }
      }
    } else {
      if (highlightedColorId !== null) {
        ctx.save();
        ctx.globalAlpha = 0.45;
        drawEmptyPin(ctx, sx, sy, scale, viewMode, isRectangularGrid, Boolean(tracingLayer), theme);
        ctx.restore();
      } else {
        drawEmptyPin(ctx, sx, sy, scale, viewMode, isRectangularGrid, Boolean(tracingLayer), theme);
      }
    }
  }

  // Multi-plate 29x29 join guides
  drawMultiPlateGuides(ctx, board, camera);

  // Optional edge coordinate numbers (1, 2, 3...)
  if (showGuides) {
    drawCoordinateLabels(ctx, board, camera);
  }

  // Disconnected / isolated bead warnings
  if (warningPinIds && warningPinIds.size > 0) {
    ctx.save();
    const factor = viewMode === 'ironed' ? 0.51 : viewMode === 'flat' ? 0.49 : 0.51;
    for (const id of warningPinIds) {
      const pin = board.pinById.get(id);
      if (!pin) continue;
      if (pin.x < cullMinX || pin.x > cullMaxX || pin.y < cullMinY || pin.y > cullMaxY) {
        continue;
      }
      const sx = camera.offsetX + pin.x * scale;
      const sy = camera.offsetY + pin.y * scale;

      traceBeadOutlinePath(ctx, sx, sy, scale, viewMode, isRectangularGrid, factor);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.lineWidth = Math.max(3, scale * 0.14);
      ctx.stroke();

      traceBeadOutlinePath(ctx, sx, sy, scale, viewMode, isRectangularGrid, factor);
      ctx.strokeStyle = '#EA580C';
      ctx.lineWidth = Math.max(1.8, scale * 0.085);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Live symmetry axis guides
  drawSymmetryAxes(ctx, board, camera, symmetry);

  // Shape tool live preview
  if (previewPinIds.length > 0 && previewColorHex) {
    ctx.save();
    ctx.globalAlpha = 0.68;
    const previewFactor = viewMode === 'ironed' ? 0.49 : viewMode === 'flat' ? 0.47 : 0.44;
    for (const id of previewPinIds) {
      const pin = board.pinById.get(id);
      if (!pin) continue;
      if (pin.x < cullMinX || pin.x > cullMaxX || pin.y < cullMinY || pin.y > cullMaxY) {
        continue;
      }
      const sx = camera.offsetX + pin.x * scale;
      const sy = camera.offsetY + pin.y * scale;
      traceBeadOutlinePath(ctx, sx, sy, scale, viewMode, isRectangularGrid, previewFactor);
      ctx.fillStyle = previewColorHex;
      ctx.fill();
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.25;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Hover highlight (active pin + mirrored pins when symmetry is enabled)
  if (hoverPins.length > 0) {
    const hoverFactor = viewMode === 'ironed' ? 0.5 : viewMode === 'flat' ? 0.48 : 0.49;
    ctx.save();
    for (let i = 0; i < hoverPins.length; i++) {
      const pin = hoverPins[i];
      const sx = camera.offsetX + pin.x * scale;
      const sy = camera.offsetY + pin.y * scale;
      const isPrimary = i === 0;

      traceBeadOutlinePath(ctx, sx, sy, scale, viewMode, isRectangularGrid, hoverFactor);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = isPrimary ? 3.5 : 2.5;
      ctx.stroke();

      traceBeadOutlinePath(ctx, sx, sy, scale, viewMode, isRectangularGrid, hoverFactor);
      ctx.strokeStyle = isEraserActive ? '#DC2626' : isPrimary ? '#0F766E' : '#14B8A6';
      ctx.lineWidth = isPrimary ? 2 : 1.5;
      if (!isPrimary) ctx.setLineDash([3, 2]);
      else ctx.setLineDash([]);
      ctx.stroke();
    }
    ctx.restore();
  }
}
