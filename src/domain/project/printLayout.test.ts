import { describe, expect, it } from 'vitest';
import { createBoard } from '../boards';
import { BUILTIN_PALETTES_MAP } from '../color';
import {
  buildCalibrationRulerSvgMm,
  buildPrintTileSvgMm,
  CALIBRATION_RULER_MM,
  computePhysicalPinsMm,
  computePrintLayout,
  mmToPdfPoints,
} from './printLayout';

describe('domain/project/printLayout — plantilla imprimible 1:1 en milímetros', () => {
  const hamaMap = new Map(BUILTIN_PALETTES_MAP.get('hama-midi')!.colors.map((c) => [c.id, c]));

  it('calcula exactamente 5,0 mm entre pivotes en Midi (y 2,5 mm Mini / 10 mm Maxi) en cualquier geometría', () => {
    const square = createBoard({ kind: 'square-large' });
    const midiPins = computePhysicalPinsMm(square, 'midi');
    const p00 = midiPins.find((p) => p.pin.id === '0,0')!;
    const p10 = midiPins.find((p) => p.pin.id === '1,0')!;
    const p01 = midiPins.find((p) => p.pin.id === '0,1')!;

    expect(p10.xMm - p00.xMm).toBeCloseTo(5.0, 6);
    expect(p01.yMm - p00.yMm).toBeCloseTo(5.0, 6);
    expect(mmToPdfPoints(p10.xMm - p00.xMm)).toBeCloseTo(14.173228, 4);

    // Mini = 2.5 mm, Maxi = 10.0 mm
    const miniPins = computePhysicalPinsMm(square, 'mini');
    expect(
      miniPins.find((p) => p.pin.id === '1,0')!.xMm - miniPins.find((p) => p.pin.id === '0,0')!.xMm,
    ).toBeCloseTo(2.5, 6);

    const maxiPins = computePhysicalPinsMm(square, 'maxi');
    expect(
      maxiPins.find((p) => p.pin.id === '1,0')!.xMm - maxiPins.find((p) => p.pin.id === '0,0')!.xMm,
    ).toBeCloseTo(10.0, 6);

    // Hexagonal Midi: distancia física entre centro y sus 6 vecinos es exactamente 5,0 mm
    const hex = createBoard({ kind: 'hex-large' });
    const hexPins = computePhysicalPinsMm(hex, 'midi');
    const hexCenter = hexPins.find((p) => p.pin.id === '0,0')!;
    for (const nId of hexCenter.pin.neighbors) {
      const n = hexPins.find((p) => p.pin.id === nId)!;
      expect(Math.hypot(n.xMm - hexCenter.xMm, n.yMm - hexCenter.yMm)).toBeCloseTo(5.0, 6);
    }
  });

  it('encaja una placa estándar 29×29 Midi en 1 sola hoja A4 y divide multi-placa 2×2 en varias hojas sin perder pivotes', () => {
    const standard = createBoard({ kind: 'square-large' });
    const singlePlan = computePrintLayout(standard, 'midi');
    expect(singlePlan.tiles).toHaveLength(1);
    expect(singlePlan.tiles[0].pins).toHaveLength(841);

    const multi = createBoard({ kind: 'square-multi', platesX: 2, platesY: 2 }); // 58x58 = 290x290 mm
    const multiPlan = computePrintLayout(multi, 'midi');
    expect(multiPlan.tiles.length).toBeGreaterThan(1);

    // Todos los 3364 pivotes deben aparecer exactamente una vez repartidos entre las hojas
    const totalPlaced = multiPlan.tiles.reduce((acc, t) => acc + t.pins.length, 0);
    expect(totalPlaced).toBe(multi.pins.length);
  });

  it('genera SVG con dimensiones físicas en mm y regla de calibración exacta de 50 mm (5 cm)', () => {
    const circle = createBoard({ kind: 'circle-small' });
    const plan = computePrintLayout(circle, 'midi');
    const svg = buildPrintTileSvgMm(plan, plan.tiles[0], circle, { '0,0': '05' }, hamaMap, {
      colorMode: 'color',
      showSymbols: true,
      showEmptyPins: true,
      includeSummarySheet: true,
    });

    expect(svg).toContain(`width="${plan.areaWidthMm}mm"`);
    expect(svg).toContain(`height="${plan.areaHeightMm}mm"`);
    expect(svg).toContain('>05</text>');

    const ruler = buildCalibrationRulerSvgMm();
    expect(CALIBRATION_RULER_MM).toBe(50);
    expect(ruler).toContain('5 cm');
    expect(ruler).toContain('x2="52"'); // 2..52 = exact 50 mm
  });
});
