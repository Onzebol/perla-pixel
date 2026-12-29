import { describe, expect, it } from 'vitest';
import { HAMA_MIDI_COLORS } from '../../domain/color';
import { findClosestBeadColorFromRgb, worldPointToTracingImagePixel } from './tracingSampler';

describe('features/tracing/tracingSampler', () => {
  const baseImage = {
    centerX: 10,
    centerY: 10,
    baseWorldWidth: 20,
    baseWorldHeight: 10,
    scale: 1,
    rotationDeg: 0,
    flipX: false,
    naturalWidth: 200,
    naturalHeight: 100,
  };

  it('mapea coordenadas de placa a píxeles de la imagen con rotación, escala y volteo', () => {
    // Centro de la imagen -> píxel central (100, 50)
    expect(worldPointToTracingImagePixel(10, 10, baseImage)).toEqual({ px: 100, py: 50 });

    // Fuera de la imagen -> null
    expect(worldPointToTracingImagePixel(30, 10, baseImage)).toBeNull();

    // Con volteo horizontal: punto a la derecha del centro (+5) cae en la mitad izquierda (u = 0.25 -> px = 50)
    expect(worldPointToTracingImagePixel(15, 10, { ...baseImage, flipX: true })).toEqual({
      px: 50,
      py: 50,
    });

    // Con rotación +90° CW: un punto abajo del centro (10, 15) correspondía a la derecha (+5, 0) antes de rotar -> u = 0.75, px = 150
    expect(worldPointToTracingImagePixel(10, 15, { ...baseImage, rotationDeg: 90 })).toEqual({
      px: 150,
      py: 50,
    });
  });

  it('encuentra el color de cuenta perceptualmente más cercano por CIEDE2000', () => {
    const solidColors = HAMA_MIDI_COLORS.filter((c) => c.finish === 'solid');
    const redMatch = findClosestBeadColorFromRgb(185, 30, 35, solidColors);
    expect(redMatch?.id).toBe('05'); // Rojo Hama Midi

    const whiteMatch = findClosestBeadColorFromRgb(250, 250, 250, solidColors);
    expect(whiteMatch?.id).toBe('01'); // Blanco Hama Midi
  });
});
