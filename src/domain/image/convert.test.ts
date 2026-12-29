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

  it('autoTrim recorta márgenes transparentes amplios para aprovechar toda la placa', () => {
    const board = createBoard({ kind: 'square-small' }); // 14x14
    // Sprite rojo de 20x20 rodeado de márgenes transparentes en lienzo 100x100
    const paddedSprite = makeImage(100, 100, (x, y) =>
      x >= 40 && x < 60 && y >= 40 && y < 60 ? [214, 36, 46, 255] : [0, 0, 0, 0],
    );

    const withoutTrim = convertImageToBeads(paddedSprite, board, HAMA_MIDI_COLORS, {
      samplingMode: 'smart',
      autoTrim: false,
    });
    const withTrim = convertImageToBeads(paddedSprite, board, HAMA_MIDI_COLORS, {
      samplingMode: 'smart',
      autoTrim: true,
    });

    expect(withoutTrim.totalBeads).toBeLessThan(30);
    expect(withTrim.totalBeads).toBeGreaterThan(150);
  });

  it('el modo smart preserva ojos oscuros pequeños que el promedio simple diluiría en blanco', () => {
    const board = createBoard({ kind: 'square-small' }); // 14x14
    // Cara blanca 56x56 (4x4 px por pivote) con un ojo negro de 2x2 px (25 % de la celda)
    const faceWithEye = makeImage(56, 56, (x, y) => {
      if (x >= 20 && x < 22 && y >= 20 && y < 22) {
        return [18, 20, 24, 255]; // ojo negro
      }
      return [250, 250, 248, 255]; // cara blanca
    });

    const smartResult = convertImageToBeads(faceWithEye, board, HAMA_MIDI_COLORS, {
      samplingMode: 'smart',
    });
    expect(smartResult.usedColorIds).toContain('18'); // Negro preservado

    // También conserva el ojo negro al limitar maxColors gracias a la selección por saliencia
    const triColorWithEye = makeImage(56, 56, (x, y) => {
      if (x >= 20 && x < 22 && y >= 20 && y < 22) return [18, 20, 24, 255]; // ojo negro (1 cuenta)
      if (x < 28) return [250, 250, 248, 255]; // blanco
      if (y < 28) return [238, 111, 167, 255]; // rosa
      return [251, 205, 230, 255]; // rosa pastel (muy cercano al rosa)
    });
    const salient = convertImageToBeads(triColorWithEye, board, HAMA_MIDI_COLORS, {
      samplingMode: 'smart',
      maxColors: 3,
    });
    expect(salient.usedColorIds).toContain('18');
  });

  it('cleanupIsolated suaviza motas de ruido de bajo contraste sin borrar ojos negros', () => {
    const board = createBoard({ kind: 'square-small' }); // 14x14
    const img = makeImage(14, 14, (x, y) => {
      if (x === 3 && y === 3) return [236, 234, 228, 255]; // mota gris clarísima (bajo contraste sobre blanco)
      if (x === 9 && y === 9) return [20, 20, 24, 255]; // ojo negro (alto contraste)
      return [248, 248, 246, 255]; // fondo blanco
    });

    const cleaned = convertImageToBeads(img, board, HAMA_MIDI_COLORS, {
      samplingMode: 'nearest',
      cleanupIsolated: true,
    });
    expect(cleaned.beads['3,3']).toBe('01'); // mota limpiada a blanco
    expect(cleaned.beads['9,9']).toBe('18'); // ojo negro intacto
  });
});
