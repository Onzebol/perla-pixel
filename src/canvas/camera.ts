import type { BoardSpec } from '../domain/boards';

export interface Camera {
  /** Offset X in CSS pixels where world coordinate (0, 0) is drawn. */
  readonly offsetX: number;
  /** Offset Y in CSS pixels where world coordinate (0, 0) is drawn. */
  readonly offsetY: number;
  /** CSS pixels per 1 normalized bead diameter. */
  readonly scale: number;
}

export const MIN_CAMERA_SCALE = 5;
export const MAX_CAMERA_SCALE = 96;

export function clampScale(scale: number): number {
  return Math.max(MIN_CAMERA_SCALE, Math.min(MAX_CAMERA_SCALE, scale));
}

export function worldToScreen(
  camera: Camera,
  worldX: number,
  worldY: number,
): { x: number; y: number } {
  return {
    x: camera.offsetX + worldX * camera.scale,
    y: camera.offsetY + worldY * camera.scale,
  };
}

export function screenToWorld(
  camera: Camera,
  screenX: number,
  screenY: number,
): { x: number; y: number } {
  return {
    x: (screenX - camera.offsetX) / camera.scale,
    y: (screenY - camera.offsetY) / camera.scale,
  };
}

export function fitBoardToViewport(
  board: BoardSpec,
  viewportWidth: number,
  viewportHeight: number,
  padding = 40,
): Camera {
  const safeW = Math.max(120, viewportWidth - padding * 2);
  const safeH = Math.max(120, viewportHeight - padding * 2);
  const boardW = Math.max(1, board.bounds.width);
  const boardH = Math.max(1, board.bounds.height);

  const scale = clampScale(Math.min(safeW / boardW, safeH / boardH));
  const offsetX = viewportWidth / 2 - board.bounds.centerX * scale;
  const offsetY = viewportHeight / 2 - board.bounds.centerY * scale;

  return { offsetX, offsetY, scale };
}

export function zoomCameraAtPoint(
  camera: Camera,
  screenX: number,
  screenY: number,
  factor: number,
): Camera {
  const nextScale = clampScale(camera.scale * factor);
  if (nextScale === camera.scale) {
    return camera;
  }

  const world = screenToWorld(camera, screenX, screenY);
  return {
    scale: nextScale,
    offsetX: screenX - world.x * nextScale,
    offsetY: screenY - world.y * nextScale,
  };
}

export interface ScreenPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * Aplica simultáneamente zoom por pellizco (pinch) y desplazamiento (pan) con dos dedos,
 * manteniendo el punto del lienzo bajo el centro de ambos dedos bloqueado durante el gesto.
 */
export function applyPinchGesture(
  camera: Camera,
  prevA: ScreenPoint,
  prevB: ScreenPoint,
  nextA: ScreenPoint,
  nextB: ScreenPoint,
): Camera {
  const prevMidX = (prevA.x + prevB.x) / 2;
  const prevMidY = (prevA.y + prevB.y) / 2;
  const nextMidX = (nextA.x + nextB.x) / 2;
  const nextMidY = (nextA.y + nextB.y) / 2;

  const prevDist = Math.hypot(prevB.x - prevA.x, prevB.y - prevA.y);
  const nextDist = Math.hypot(nextB.x - nextA.x, nextB.y - nextA.y);
  const factor = prevDist > 4 ? nextDist / prevDist : 1;

  const worldMid = screenToWorld(camera, prevMidX, prevMidY);
  const nextScale = clampScale(camera.scale * factor);

  return {
    scale: nextScale,
    offsetX: nextMidX - worldMid.x * nextScale,
    offsetY: nextMidY - worldMid.y * nextScale,
  };
}
