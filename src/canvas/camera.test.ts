import { describe, expect, it } from 'vitest';
import { createBoard } from '../domain/boards';
import {
  applyPinchGesture,
  fitBoardToViewport,
  MAX_CAMERA_SCALE,
  MIN_CAMERA_SCALE,
  screenToWorld,
  worldToScreen,
  zoomCameraAtPoint,
} from './camera';

describe('canvas/camera', () => {
  it('convierte entre coordenadas de mundo y pantalla de forma reversible', () => {
    const camera = { offsetX: 120, offsetY: 85, scale: 24 };
    const screen = worldToScreen(camera, 5.5, 3.25);
    expect(screen).toEqual({ x: 252, y: 163 });

    const back = screenToWorld(camera, screen.x, screen.y);
    expect(back.x).toBeCloseTo(5.5, 10);
    expect(back.y).toBeCloseTo(3.25, 10);
  });

  it('encaja y centra una placa dentro del viewport respetando el margen', () => {
    const board = createBoard({ kind: 'square-large' }); // 29x29
    const camera = fitBoardToViewport(board, 800, 600, 40);

    const centerScreen = worldToScreen(camera, board.bounds.centerX, board.bounds.centerY);
    expect(centerScreen.x).toBeCloseTo(400, 5);
    expect(centerScreen.y).toBeCloseTo(300, 5);
    expect(camera.scale).toBeCloseTo((600 - 80) / 29, 5);
  });

  it('mantiene fijo el punto bajo el cursor al hacer zoom y respeta los límites', () => {
    const initial = { offsetX: 100, offsetY: 50, scale: 20 };
    const cursorX = 320;
    const cursorY = 240;
    const before = screenToWorld(initial, cursorX, cursorY);

    const zoomed = zoomCameraAtPoint(initial, cursorX, cursorY, 1.5);
    expect(zoomed.scale).toBe(30);
    const after = screenToWorld(zoomed, cursorX, cursorY);
    expect(after.x).toBeCloseTo(before.x, 10);
    expect(after.y).toBeCloseTo(before.y, 10);

    expect(zoomCameraAtPoint(initial, cursorX, cursorY, 100).scale).toBe(MAX_CAMERA_SCALE);
    expect(zoomCameraAtPoint(initial, cursorX, cursorY, 0.001).scale).toBe(MIN_CAMERA_SCALE);
  });

  it('aplica pellizco (pinch-zoom) y arrastre simultáneo con dos dedos sin deriva', () => {
    const initial = { offsetX: 100, offsetY: 100, scale: 20 };
    const prevA = { x: 150, y: 200 };
    const prevB = { x: 250, y: 200 };
    // Mismo centro desplazado (+30, -20) y distancia duplicada (100 -> 200)
    const nextA = { x: 130, y: 180 };
    const nextB = { x: 330, y: 180 };

    const prevMidWorld = screenToWorld(initial, 200, 200);
    const updated = applyPinchGesture(initial, prevA, prevB, nextA, nextB);

    expect(updated.scale).toBeCloseTo(40, 10);
    const nextMidWorld = screenToWorld(updated, 230, 180);
    expect(nextMidWorld.x).toBeCloseTo(prevMidWorld.x, 10);
    expect(nextMidWorld.y).toBeCloseTo(prevMidWorld.y, 10);
  });
});
