import { describe, expect, it } from 'vitest';
import { BUILTIN_PALETTES_MAP, type ColorPalette } from '../color';
import {
  parseProjectFile,
  PROJECT_FILE_FORMAT,
  PROJECT_FILE_VERSION,
  sanitizeFilename,
  serializeProjectFile,
} from './projectFile';

describe('domain/project/projectFile — formato .perlapixel', () => {
  const hama = BUILTIN_PALETTES_MAP.get('hama-midi')!;

  it('serializa y deserializa un proyecto completo con fidelidad exacta', () => {
    const json = serializeProjectFile({
      name: 'Pingüino navideño',
      boardConfig: { kind: 'square-multi', platesX: 2, platesY: 1 },
      beadSize: 'midi',
      palette: hama,
      beads: { '0,0': '01', '29,14': '05', '57,28': '18' },
    });

    const result = parseProjectFile(json);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.data.format).toBe(PROJECT_FILE_FORMAT);
    expect(result.data.version).toBe(PROJECT_FILE_VERSION);
    expect(result.data.name).toBe('Pingüino navideño');
    expect(result.data.boardConfig).toEqual({ kind: 'square-multi', platesX: 2, platesY: 1 });
    expect(result.data.beadSize).toBe('midi');
    expect(result.data.paletteId).toBe('hama-midi');
    expect(result.data.beads).toEqual({ '0,0': '01', '29,14': '05', '57,28': '18' });
  });

  it('embebe y valida paletas personalizadas y descarta pivotes inexistentes', () => {
    const custom: ColorPalette = {
      id: 'custom-1',
      name: 'Mis pasteles',
      brand: 'custom',
      description: 'Personalizada',
      isCustom: true,
      colors: [
        { id: 'C1', code: 'C1', name: 'Lila', hex: '#A78BFA', symbol: 'L', finish: 'pearl' },
      ],
    };

    const json = serializeProjectFile({
      name: 'Estrella',
      boardConfig: { kind: 'star-small' },
      beadSize: 'mini',
      palette: custom,
      beads: { '0,0': 'C1', '999,999': 'C1' },
    });

    const parsed = parseProjectFile(json);
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.data.customPalette?.name).toBe('Mis pasteles');
    expect(parsed.data.beads).toEqual({ '0,0': 'C1' });
  });

  it('rechaza archivos corruptos, formatos ajenos y versiones incompatibles con mensajes claros', () => {
    expect(parseProjectFile('{json roto').ok).toBe(false);
    expect(parseProjectFile(JSON.stringify({ format: 'otro', version: 1 })).ok).toBe(false);
    expect(parseProjectFile(JSON.stringify({ format: 'perla-pixel', version: 99 })).ok).toBe(false);
    expect(
      parseProjectFile(
        JSON.stringify({
          format: 'perla-pixel',
          version: 1,
          boardConfig: { kind: 'inexistente' },
          beadSize: 'midi',
          paletteId: 'hama-midi',
          beads: {},
        }),
      ).ok,
    ).toBe(false);
  });

  it('sanitiza nombres de archivo con tildes y espacios', () => {
    expect(sanitizeFilename('Corazón de María #1')).toBe('corazon-de-maria-1');
    expect(sanitizeFilename('   ')).toBe('perla-pixel');
  });
});
