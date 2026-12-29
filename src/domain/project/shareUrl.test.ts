import { describe, expect, it } from 'vitest';
import { createBoard, type BoardConfig } from '../boards';
import { BUILTIN_PALETTES_MAP, type ColorPalette } from '../color';
import {
  buildShareUrl,
  decodeProjectFromShareToken,
  encodeProjectToShareToken,
  extractShareTokenFromHash,
} from './shareUrl';

describe('domain/project/shareUrl — compartir diseño en URL autocontenida', () => {
  const hama = BUILTIN_PALETTES_MAP.get('hama-midi')!;
  const pyssla = BUILTIN_PALETTES_MAP.get('ikea-pyssla')!;

  it('realiza round-trip exacto en todas las geometrías de placa y tamaños de cuenta', () => {
    const configs: BoardConfig[] = [
      { kind: 'square-small' },
      { kind: 'square-medium' },
      { kind: 'square-large' },
      { kind: 'square-multi', platesX: 2, platesY: 2 },
      { kind: 'square-custom', width: 17, height: 11 },
      { kind: 'hex-large' },
      { kind: 'circle-large' },
      { kind: 'heart-small' },
      { kind: 'star-large' },
      { kind: 'flower' },
      { kind: 'cat' },
      { kind: 'bunny' },
      { kind: 'pony' },
    ];

    for (const boardConfig of configs) {
      const board = createBoard(boardConfig);
      const beads: Record<string, string> = {};
      // Pintar varias franjas y puntos sueltos
      for (let i = 0; i < Math.min(40, board.pins.length); i++) {
        beads[board.pins[i].id] = i % 3 === 0 ? '05' : i % 3 === 1 ? '08' : '01';
      }
      beads[board.pins[board.pins.length - 1].id] = '18';

      const token = encodeProjectToShareToken({
        boardConfig,
        beadSize: 'mini',
        palette: hama,
        beads,
      });

      const decoded = decodeProjectFromShareToken(token);
      expect(decoded.ok, `Fallo en ${board.id}`).toBe(true);
      if (!decoded.ok) continue;

      expect(decoded.project.boardConfig).toEqual(boardConfig);
      expect(decoded.project.beadSize).toBe('mini');
      expect(decoded.project.paletteId).toBe('hama-midi');
      expect(decoded.project.beads).toEqual(beads);
    }
  });

  it('produce una URL muy compacta para un diseño típico en placa 29×29', () => {
    const board = createBoard({ kind: 'square-large' });
    const beads: Record<string, string> = {};
    // Bloque central de 15x15 con 4 colores (225 cuentas)
    for (let r = 7; r < 22; r++) {
      for (let c = 7; c < 22; c++) {
        beads[`${c},${r}`] = r < 14 ? (c < 14 ? '05' : '03') : c < 14 ? '08' : '10';
      }
    }

    const token = encodeProjectToShareToken({
      boardConfig: board.config,
      beadSize: 'midi',
      palette: hama,
      beads,
    });
    const url = buildShareUrl('https://onzebol.github.io/perla-pixel/', token);

    expect(url.length).toBeLessThan(350);
    expect(extractShareTokenFromHash(new URL(url).hash)).toBe(token);

    const decoded = decodeProjectFromShareToken(token);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.project.beads).toEqual(beads);
    }
  });

  it('preserva paletas personalizadas y marcas distintas como IKEA Pyssla', () => {
    const customPalette: ColorPalette = {
      id: 'custom-arcoiris',
      name: 'Mi caja pastel',
      brand: 'custom',
      description: 'Personalizada',
      isCustom: true,
      colors: [
        { id: 'M01', code: 'M01', name: 'Coral', hex: '#FF5A5F', symbol: 'C', finish: 'neon' },
        { id: 'M02', code: 'M02', name: 'Menta', hex: '#5CC8B0', symbol: 'M', finish: 'pearl' },
        { id: 'M03', code: 'M03', name: 'No usado', hex: '#000000', symbol: 'X', finish: 'solid' },
      ],
    };

    const token = encodeProjectToShareToken({
      boardConfig: { kind: 'square-small' },
      beadSize: 'maxi',
      palette: customPalette,
      beads: { '2,2': 'M01', '3,2': 'M02' },
    });

    const decoded = decodeProjectFromShareToken(token);
    expect(decoded.ok).toBe(true);
    if (decoded.ok) {
      expect(decoded.project.paletteId).toBe('custom-arcoiris');
      expect(decoded.project.customPalette?.name).toBe('Mi caja pastel');
      // Solo embebe los 2 colores utilizados
      expect(decoded.project.customPalette?.colors).toHaveLength(2);
      expect(decoded.project.customPalette?.colors[0].finish).toBe('neon');
      expect(decoded.project.customPalette?.colors[1].finish).toBe('pearl');
      expect(decoded.project.beads).toEqual({ '2,2': 'M01', '3,2': 'M02' });
    }

    const pysslaToken = encodeProjectToShareToken({
      boardConfig: { kind: 'square-small' },
      beadSize: 'midi',
      palette: pyssla,
      beads: { '0,0': 'PY04' },
    });
    const decodedPyssla = decodeProjectFromShareToken(pysslaToken);
    expect(decodedPyssla.ok).toBe(true);
    if (decodedPyssla.ok) {
      expect(decodedPyssla.project.paletteId).toBe('ikea-pyssla');
      expect(decodedPyssla.project.beads).toEqual({ '0,0': 'PY04' });
    }
  });

  it('soporta placas vacías y detecta enlaces corruptos, truncados o de versión desconocida', () => {
    const emptyToken = encodeProjectToShareToken({
      boardConfig: { kind: 'heart-small' },
      beadSize: 'midi',
      palette: hama,
      beads: {},
    });
    const decodedEmpty = decodeProjectFromShareToken(emptyToken);
    expect(decodedEmpty.ok).toBe(true);
    if (decodedEmpty.ok) {
      expect(decodedEmpty.project.beads).toEqual({});
      expect(decodedEmpty.project.boardConfig).toEqual({ kind: 'heart-small' });
    }

    expect(decodeProjectFromShareToken('99.AAAA').ok).toBe(false);
    expect(decodeProjectFromShareToken('sin-punto').ok).toBe(false);
    expect(decodeProjectFromShareToken('1.!!!invalido!!!').ok).toBe(false);
    expect(decodeProjectFromShareToken(emptyToken.slice(0, 6)).ok).toBe(false);
    expect(extractShareTokenFromHash('#otro=123')).toBeNull();
  });
});
