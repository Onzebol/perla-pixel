import { describe, expect, it } from 'vitest';
import { createBoard } from '../boards';
import { HAMA_MIDI_COLORS } from '../color';
import { convertImageToBeads, type RgbaImageData } from './index';

function makeImage(
  width: number,
  height: number,
  pixelFn: (x: number, y: number) => [number, number, number, number],
): RgbaImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = pixelFn(x, y);
      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = a;
    }
  }
  return { width, height, data };
}

describe('domain/image — motor de conversión de imagen a abalorios', () => {
  it('convierte una imagen bicolor en placa cuadrada y respeta targetWidth para usar menos cuentas', () => {
    const board = createBoard({ kind: 'square-large' }); // 29x29 = 841
    const img = makeImage(40, 40, (x) => (x < 20 ? [214, 36, 46, 255] : [29, 107, 194, 255]));

    const full = convertImageToBeads(img, board, HAMA_MIDI_COLORS, { samplingMode: 'nearest' });
    expect(full.totalBeads).toBe(841);
    expect(full.beads['0,14']).toBe('05'); // Rojo
    expect(full.beads['28,14']).toBe('08'); // Azul

    const small = convertImageToBeads(img, board, HAMA_MIDI_COLORS, {
      targetWidth: 14,
      targetHeight: 14,
      samplingMode: 'area',
    });
    expect(small.totalBeads).toBeLessThan(250);
    expect(small.totalBeads).toBeGreaterThan(150);
    // Esquinas exteriores de la placa 29x29 deben quedar vacías
    expect(small.beads['0,0']).toBeUndefined();
    expect(small.beads['28,28']).toBeUndefined();
  });

  it('muestrea correctamente geometrías hexagonales y circulares', () => {
    const hex = createBoard({ kind: 'hex-small' }); // 169 pivotes
    const solidGreen = makeImage(20, 20, () => [19, 165, 82, 255]);
    const hexResult = convertImageToBeads(solidGreen, hex, HAMA_MIDI_COLORS, {
      preserveAspectRatio: false,
    });
    expect(hexResult.totalBeads).toBe(169);
    expect(hexResult.usedColorIds).toEqual(['10']); // Verde

    const circle = createBoard({ kind: 'circle-small' });
    const circleResult = convertImageToBeads(solidGreen, circle, HAMA_MIDI_COLORS);
    expect(circleResult.totalBeads).toBeGreaterThan(140);
    expect(circleResult.usedColorIds).toEqual(['10']);
  });

  it('elimina fondo uniforme exterior desde las esquinas preservando detalles internos blancos', () => {
    const board = createBoard({ kind: 'square-small' }); // 14x14
    // Fondo blanco (255,255,255), anillo rojo en el centro y corazón blanco interior
    const img = makeImage(14, 14, (x, y) => {
      const dx = Math.abs(x - 6.5);
      const dy = Math.abs(y - 6.5);
      const cheb = Math.max(dx, dy);
      if (cheb <= 1.6) return [255, 255, 255, 255]; // centro blanco protegido
      if (cheb <= 3.6) return [214, 36, 46, 255]; // anillo rojo
      return [255, 255, 255, 255]; // fondo blanco exterior
    });

    const result = convertImageToBeads(img, board, HAMA_MIDI_COLORS, {
      samplingMode: 'nearest',
      backgroundMode: 'auto-corners',
      backgroundTolerance: 15,
    });

    expect(result.detectedBackgroundHex).toBe('#FFFFFF');
    // Esquina exterior eliminada
    expect(result.beads['0,0']).toBeUndefined();
    // Centro blanco interior preservado
    expect(result.beads['6,6']).toBe('01');
    // Anillo rojo presente
    expect(result.beads['4,6']).toBe('05');
  });

  it('ignora píxeles transparentes (canal alfa) y respeta el límite de máximo de colores', () => {
    const board = createBoard({ kind: 'square-small' }); // 14x14
    // 4 cuadrantes de 4 colores distintos + franja transparente
    const img = makeImage(14, 14, (x, y) => {
      if (y === 0) return [0, 0, 0, 0];
      if (x < 7 && y < 7) return [214, 36, 46, 255]; // rojo
      if (x >= 7 && y < 7) return [29, 107, 194, 255]; // azul
      if (x < 7 && y >= 7) return [19, 165, 82, 255]; // verde
      return [247, 204, 27, 255]; // amarillo
    });

    const limited = convertImageToBeads(img, board, HAMA_MIDI_COLORS, {
      samplingMode: 'nearest',
      maxColors: 2,
    });

    expect(limited.beads['5,0']).toBeUndefined(); // fila transparente
    expect(limited.usedColorIds.length).toBeLessThanOrEqual(2);
    expect(limited.totalBeads).toBe(14 * 13);
  });

  it('soporta dithering Floyd-Steinberg opcional sin fallar en placa cuadrada y hexagonal', () => {
    const gradient = makeImage(20, 20, (x) => {
      const v = Math.round((x / 19) * 255);
      return [v, v, v, 255];
    });
    const bwPalette = HAMA_MIDI_COLORS.filter((c) => c.id === '01' || c.id === '18');

    const square = createBoard({ kind: 'square-small' });
    const ditheredSq = convertImageToBeads(gradient, square, bwPalette, {
      ditheringStrength: 0.8,
    });
    expect(ditheredSq.totalBeads).toBe(196);
    expect([...ditheredSq.usedColorIds].sort()).toEqual(['01', '18']);

    const hex = createBoard({ kind: 'hex-small' });
    const ditheredHex = convertImageToBeads(gradient, hex, bwPalette, {
      ditheringStrength: 0.8,
      preserveAspectRatio: false,
    });
    expect(ditheredHex.totalBeads).toBe(169);
    expect([...ditheredHex.usedColorIds].sort()).toEqual(['01', '18']);
  });
});
