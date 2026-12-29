import { describe, expect, it } from 'vitest';
import {
  BUILTIN_PALETTES,
  BUILTIN_PALETTES_MAP,
  deltaE2000,
  findClosestColor,
  getContrastInk,
  HAMA_MIDI_COLORS,
  hexToLab,
  IKEA_PYSSLA_COLORS,
  INVENTORY_PRESETS,
  isValidHexColor,
  PERLER_COLORS,
  remapBeadsToPalette,
} from './index';

describe('domain/color — catálogos calibrados y colorimetría CIELAB', () => {
  it('valida que todos los catálogos tienen IDs y códigos únicos y valores HEX válidos', () => {
    expect(HAMA_MIDI_COLORS.length).toBeGreaterThanOrEqual(55);
    expect(IKEA_PYSSLA_COLORS.length).toBeGreaterThanOrEqual(16);
    expect(PERLER_COLORS.length).toBeGreaterThanOrEqual(30);

    for (const palette of BUILTIN_PALETTES) {
      const ids = new Set<string>();
      const codes = new Set<string>();
      for (const color of palette.colors) {
        expect(ids.has(color.id), `ID duplicado ${color.id} en ${palette.id}`).toBe(false);
        expect(codes.has(color.code), `Código duplicado ${color.code} en ${palette.id}`).toBe(
          false,
        );
        expect(isValidHexColor(color.hex), `HEX inválido ${color.hex} en ${color.id}`).toBe(true);
        expect(color.name.trim().length).toBeGreaterThan(0);
        expect(color.symbol.trim().length).toBeGreaterThan(0);
        ids.add(color.id);
        codes.add(color.code);
      }
    }
  });

  it('valida que todos los presets de inventario referencian paletas y colores existentes', () => {
    const maletin = INVENTORY_PRESETS.find((p) => p.id === 'hama-maletin-19');
    expect(maletin).toBeDefined();
    expect(maletin!.colorIds).toHaveLength(19);

    for (const preset of INVENTORY_PRESETS) {
      const palette = BUILTIN_PALETTES_MAP.get(preset.paletteId);
      expect(palette, `Paleta inexistente ${preset.paletteId}`).toBeDefined();
      const validIds = new Set(palette!.colors.map((c) => c.id));
      for (const colorId of preset.colorIds) {
        expect(validIds.has(colorId), `Color ${colorId} inexistente en ${preset.paletteId}`).toBe(
          true,
        );
      }
    }
  });

  it('calcula CIELAB (D65) y CIEDE2000 con valores conocidos de referencia', () => {
    const white = hexToLab('#FFFFFF');
    const black = hexToLab('#000000');
    expect(white.L).toBeCloseTo(100, 1);
    expect(white.a).toBeCloseTo(0, 1);
    expect(white.b).toBeCloseTo(0, 1);
    expect(black.L).toBeCloseTo(0, 1);

    expect(deltaE2000(white, white)).toBeCloseTo(0, 8);
    expect(deltaE2000(white, black)).toBeGreaterThan(95);

    // Rojo está mucho más cerca de naranja que de azul
    const red = hexToLab('#D6242E');
    const orange = hexToLab('#FF6B10');
    const blue = hexToLab('#1D6BC2');
    expect(deltaE2000(red, orange)).toBeLessThan(deltaE2000(red, blue));
  });

  it('encuentra el color más cercano y remapea un diseño al cambiar de marca', () => {
    const closestToRed = findClosestColor('#D6242E', IKEA_PYSSLA_COLORS);
    expect(closestToRed?.id).toBe('PY04');

    const hamaMap = new Map(HAMA_MIDI_COLORS.map((c) => [c.id, c]));
    const remapped = remapBeadsToPalette(
      { '0,0': '05', '1,0': '08', '2,0': '01' },
      hamaMap,
      PERLER_COLORS,
    );

    expect(remapped['0,0']).toBe('P05'); // Rojo Hama -> Rojo Perler
    expect(remapped['1,0']).toBe('P08'); // Azul Hama -> Azul oscuro Perler
    expect(remapped['2,0']).toBe('P01'); // Blanco Hama -> Blanco Perler
  });

  it('elige tinta de contraste legible sobre blanco y negro', () => {
    expect(getContrastInk('#FFFFFF')).toBe('#111827');
    expect(getContrastInk('#1E2024')).toBe('#FFFFFF');
  });
});
