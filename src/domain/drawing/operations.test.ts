import { describe, expect, it } from 'vitest';
import { createBoard } from '../boards';
import {
  adaptDrawingToBoard,
  analyzeBeadConnectivity,
  centerBeadsOnBoard,
  flipBeadsOnBoard,
  floodFillPinIds,
  getBeadsBounds,
  getCirclePinIds,
  getInterpolatedPinIds,
  getLinePinIds,
  getRectanglePinIds,
  getSymmetryPins,
  resizeBeadsOnBoard,
  rotateBeadsOnBoard,
  shiftBeadsOnBoard,
  type BeadMap,
} from './operations';
import { layoutPixelText, renderPixelTextToBoard } from './pixelFont';

describe('domain/drawing — operaciones puras de dibujo', () => {
  it('calcula pivotes simétricos en horizontal, vertical y 4 cuadrantes', () => {
    const board = createBoard({ kind: 'square-small' }); // 14x14 -> cols 0..13, center 6.5
    const pin = board.pinById.get('1,2')!;

    expect(getSymmetryPins(board, pin, 'none').map((p) => p.id)).toEqual(['1,2']);
    expect(getSymmetryPins(board, pin, 'horizontal').map((p) => p.id)).toEqual(['1,2', '12,2']);
    expect(getSymmetryPins(board, pin, 'vertical').map((p) => p.id)).toEqual(['1,2', '1,11']);
    expect(getSymmetryPins(board, pin, 'quad').map((p) => p.id)).toEqual([
      '1,2',
      '12,2',
      '1,11',
      '12,11',
    ]);
  });

  it('calcula simetría correctamente en placas hexagonales y circulares', () => {
    const hex = createBoard({ kind: 'hex-small' });
    const hexPin = hex.pinById.get('3,-2')!; // x = 2, y = -sqrt(3)
    const hexQuad = getSymmetryPins(hex, hexPin, 'quad');
    expect(hexQuad).toHaveLength(4);

    const circle = createBoard({ kind: 'circle-small' });
    const ringPin = circle.pinById.get('2,1')!; // ring 2, 12 pins -> 30°
    const circleQuad = getSymmetryPins(circle, ringPin, 'quad');
    expect(circleQuad).toHaveLength(4);
  });

  it('interpola trazos rápidos sin dejar huecos entre pivotes lejanos', () => {
    const board = createBoard({ kind: 'square-small' });
    const from = board.pinById.get('0,0')!;
    const to = board.pinById.get('6,0')!;
    const ids = getInterpolatedPinIds(board, from, to);
    expect(ids).toEqual(['0,0', '1,0', '2,0', '3,0', '4,0', '5,0', '6,0']);
  });

  it('genera líneas, rectángulos y círculos (contorno y relleno)', () => {
    const board = createBoard({ kind: 'square-small' });

    const line = getLinePinIds(board, board.pinById.get('1,1')!, board.pinById.get('4,4')!);
    expect(line).toEqual(['1,1', '2,2', '3,3', '4,4']);

    const rectOutline = getRectanglePinIds(
      board,
      board.pinById.get('2,2')!,
      board.pinById.get('4,4')!,
      false,
    );
    expect(rectOutline).toHaveLength(8);
    expect(rectOutline).not.toContain('3,3');

    const rectFilled = getRectanglePinIds(
      board,
      board.pinById.get('2,2')!,
      board.pinById.get('4,4')!,
      true,
    );
    expect(rectFilled).toHaveLength(9);
    expect(rectFilled).toContain('3,3');

    const circleOutline = getCirclePinIds(
      board,
      board.pinById.get('7,7')!,
      board.pinById.get('10,7')!,
      false,
    );
    expect(circleOutline).toContain('10,7');
    expect(circleOutline).toContain('4,7');
    expect(circleOutline).not.toContain('7,7');

    const circleFilled = getCirclePinIds(
      board,
      board.pinById.get('7,7')!,
      board.pinById.get('9,7')!,
      true,
    );
    expect(circleFilled).toContain('7,7');
    expect(circleFilled).toContain('9,7');
  });

  it('respeta fronteras en flood fill en placas cuadrada, hexagonal y circular', () => {
    // 1. Cuadrada: caja cerrada de 3x3 con hueco en el centro (3,3)
    const square = createBoard({ kind: 'square-small' });
    const boxIds = getRectanglePinIds(
      square,
      square.pinById.get('2,2')!,
      square.pinById.get('4,4')!,
      false,
    );
    const squareBeads: Record<string, string> = {};
    for (const id of boxIds) squareBeads[id] = '18';

    expect(floodFillPinIds(square, squareBeads, '3,3', '05')).toEqual(['3,3']);
    // Rellenar el borde negro cambia exactamente los 8 pivotes del contorno
    expect(floodFillPinIds(square, squareBeads, '2,2', '05').sort()).toEqual([...boxIds].sort());

    // 2. Hexagonal: rodear el centro (0,0) con sus 6 vecinos
    const hex = createBoard({ kind: 'hex-small' });
    const center = hex.pinById.get('0,0')!;
    const hexBeads: Record<string, string> = {};
    for (const nId of center.neighbors) hexBeads[nId] = '18';
    expect(floodFillPinIds(hex, hexBeads, '0,0', '03')).toEqual(['0,0']);

    // 3. Circular: rodear el centro con todo el anillo 1 (6 pivotes)
    const circle = createBoard({ kind: 'circle-small' });
    const circleBeads: Record<string, string> = {};
    for (let i = 0; i < 6; i++) circleBeads[`1,${i}`] = '18';
    expect(floodFillPinIds(circle, circleBeads, '0,0', '08')).toEqual(['0,0']);

    // No-op si el color destino coincide con el color origen
    expect(floodFillPinIds(circle, circleBeads as BeadMap, '1,0', '18')).toEqual([]);
  });

  it('adapta y centra un dibujo al cambiar de una base pequeña a una grande', () => {
    const small = createBoard({ kind: 'square-small' }); // 14x14 center (6.5, 6.5)
    const large = createBoard({ kind: 'square-large' }); // 29x29 center (14, 14) -> delta (+8, +8)
    const adapted = adaptDrawingToBoard(small, { '6,6': '05', '7,7': '08' }, large);
    expect(adapted).toEqual({ '14,14': '05', '15,15': '08' });
  });

  it('desplaza y centra un diseño completo sobre placas cuadradas y hexagonales', () => {
    const square = createBoard({ kind: 'square-small' }); // 14x14, cols 0..13
    const shifted = shiftBeadsOnBoard(square, { '1,1': '05', '2,1': '08' }, 3, 2);
    expect(shifted).toEqual({ '4,3': '05', '5,3': '08' });

    // Centrar un bloque 2x2 colocado en la esquina superior izquierda (0,0..1,1)
    const centered = centerBeadsOnBoard(square, {
      '0,0': '05',
      '1,0': '05',
      '0,1': '05',
      '1,1': '05',
    });
    // Centro de 14x14 es 6.5 -> centro del bloque 2x2 (0.5, 0.5) se mueve (+6, +6) a 6..7
    expect(centered).toEqual({
      '6,6': '05',
      '7,6': '05',
      '6,7': '05',
      '7,7': '05',
    });
  });

  it('detecta cuentas sueltas e islas desconectadas antes de planchar en cualquier geometría', () => {
    const square = createBoard({ kind: 'square-small' });

    // Placa vacía -> 0 componentes
    expect(analyzeBeadConnectivity(square, {})).toEqual({
      componentCount: 0,
      isolatedPinIds: [],
      detachedPinIds: [],
      warningPinIds: [],
    });

    // Una sola pieza conexa de 3 cuentas -> sin avisos
    expect(analyzeBeadConnectivity(square, { '3,3': '05', '4,3': '05', '4,4': '08' })).toEqual({
      componentCount: 1,
      isolatedPinIds: [],
      detachedPinIds: [],
      warningPinIds: [],
    });

    // Cuerpo principal (3 cuentas) + isla de 2 cuentas + 1 cuenta aislada
    const report = analyzeBeadConnectivity(square, {
      '2,2': '05',
      '3,2': '05',
      '4,2': '05',
      '8,8': '08',
      '9,8': '08',
      '12,12': '03',
    });
    expect(report.componentCount).toBe(3);
    expect(report.isolatedPinIds).toEqual(['12,12']);
    expect([...report.detachedPinIds].sort()).toEqual(['12,12', '8,8', '9,8']);
    expect([...report.warningPinIds].sort()).toEqual(['12,12', '8,8', '9,8']);

    // También funciona en placas hexagonales (6 vecinos por pivote)
    const hex = createBoard({ kind: 'hex-small' });
    const hexReport = analyzeBeadConnectivity(hex, { '0,0': '05', '1,0': '05', '-4,4': '08' });
    expect(hexReport.componentCount).toBe(2);
    expect(hexReport.isolatedPinIds).toEqual(['-4,4']);
  });

  it('voltea horizontal/verticalmente y rota 90° un diseño completo conservando todas las cuentas', () => {
    const square = createBoard({ kind: 'square-small' }); // 14x14, center 6.5
    // Forma en L: (2,2), (2,3), (3,3)
    const shape: BeadMap = { '2,2': '05', '2,3': '05', '3,3': '08' };

    const flippedH = flipBeadsOnBoard(square, shape, 'horizontal');
    expect(flippedH).toEqual({ '3,2': '05', '3,3': '05', '2,3': '08' });

    const flippedV = flipBeadsOnBoard(square, shape, 'vertical');
    expect(flippedV).toEqual({ '2,3': '05', '2,2': '05', '3,2': '08' });

    // Rotar 90° CW 4 veces sobre placa cuadrada devuelve exactamente el diseño original
    let rotated: BeadMap = { '0,0': '05', '1,0': '08' };
    rotated = rotateBeadsOnBoard(square, rotated, 'cw');
    expect(rotated).toEqual({ '13,0': '05', '13,1': '08' });
    rotated = rotateBeadsOnBoard(square, rotated, 'cw');
    rotated = rotateBeadsOnBoard(square, rotated, 'cw');
    rotated = rotateBeadsOnBoard(square, rotated, 'cw');
    expect(rotated).toEqual({ '0,0': '05', '1,0': '08' });
  });

  it('genera texto pixelado centrado (incluyendo Ñ, tildes y símbolos) sobre cualquier placa', () => {
    const layout = layoutPixelText('ÑÁ♥');
    expect(layout.width).toBeGreaterThan(10);
    expect(layout.height).toBe(5);
    expect(layout.pixels.length).toBeGreaterThan(20);

    const board = createBoard({ kind: 'square-large' });
    const rendered = renderPixelTextToBoard(board, 'HOLA', '05');
    expect(rendered.placedCount).toBe(rendered.totalPixels);
    expect(rendered.placedCount).toBeGreaterThan(30);
    for (const [pinId, colorId] of Object.entries(rendered.beads)) {
      expect(board.pinById.has(pinId)).toBe(true);
      expect(colorId).toBe('05');
    }
  });

  it('redimensiona un diseño (reduce para ahorrar abalorios o amplía) en placas cuadradas y no rectangulares', () => {
    const board = createBoard({ kind: 'square-large' }); // 29x29
    // Cuadrado rojo 12x12 con borde negro (144 cuentas)
    const square12: Record<string, string> = {};
    for (let r = 8; r < 20; r++) {
      for (let c = 8; c < 20; c++) {
        const isBorder = r === 8 || r === 19 || c === 8 || c === 19;
        square12[`${c},${r}`] = isBorder ? '18' : '05';
      }
    }

    const bounds = getBeadsBounds(board, square12);
    expect(bounds?.width).toBe(12);
    expect(bounds?.height).toBe(12);
    expect(bounds?.count).toBe(144);

    // Reducir al 50 % -> 6x6 = 36 cuentas (ahorro de 108 cuentas = 75 %)
    const shrunk = resizeBeadsOnBoard(board, square12, {
      scale: 0.5,
      mode: 'dominant',
      colorHexMap: new Map([
        ['18', '#1E2024'],
        ['05', '#D6242E'],
      ]),
    });
    expect(shrunk.originalBeads).toBe(144);
    expect(shrunk.width).toBe(6);
    expect(shrunk.height).toBe(6);
    expect(shrunk.totalBeads).toBe(36);
    expect(shrunk.savedBeads).toBe(108);
    expect(shrunk.savedPercent).toBe(75);
    // Conserva tanto el contorno negro como el interior rojo
    expect(Object.values(shrunk.beads)).toContain('18');
    expect(Object.values(shrunk.beads)).toContain('05');

    // Ampliar un bloque 4x4 al doble (8x8 = 64 cuentas)
    const small4: Record<string, string> = {};
    for (let r = 10; r < 14; r++) {
      for (let c = 10; c < 14; c++) {
        small4[`${c},${r}`] = '08';
      }
    }
    const enlarged = resizeBeadsOnBoard(board, small4, { targetWidth: 8, targetHeight: 8 });
    expect(enlarged.width).toBe(8);
    expect(enlarged.height).toBe(8);
    expect(enlarged.totalBeads).toBe(64);
    expect(enlarged.savedBeads).toBe(-48);

    // También funciona en placas hexagonales
    const hex = createBoard({ kind: 'hex-small' });
    const hexAll: Record<string, string> = {};
    for (const p of hex.pins) hexAll[p.id] = '10';
    const hexShrunk = resizeBeadsOnBoard(hex, hexAll, { scale: 0.6 });
    expect(hexShrunk.totalBeads).toBeGreaterThan(30);
    expect(hexShrunk.totalBeads).toBeLessThan(100);
    expect(hexShrunk.savedBeads).toBeGreaterThan(60);
  });
});
