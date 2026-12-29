import { beforeEach, describe, expect, it } from 'vitest';
import { createBoard } from '../domain/boards';
import {
  MAX_TRACING_OPACITY,
  MAX_TRACING_SCALE,
  MIN_TRACING_OPACITY,
  MIN_TRACING_SCALE,
  normalizeRotationDeg,
  useTracingStore,
} from './tracingStore';

describe('store/tracingStore — modo calco con imagen de fondo', () => {
  const board = createBoard({ kind: 'square-large' }); // 29x29, center (14, 14)

  beforeEach(() => {
    useTracingStore.getState().clearImage();
  });

  it('ajusta y centra la imagen al cargarla respetando su proporción y activa el modo ajuste', () => {
    useTracingStore.getState().setImage(
      {
        src: 'data:image/png;base64,abc',
        label: 'dibujo.png',
        naturalWidth: 800,
        naturalHeight: 400, // 2:1
      },
      board.bounds,
    );

    const { image, isAdjusting } = useTracingStore.getState();
    expect(isAdjusting).toBe(true);
    expect(image).not.toBeNull();
    expect(image!.centerX).toBe(14);
    expect(image!.centerY).toBe(14);
    expect(image!.baseWorldWidth).toBeCloseTo(29, 5);
    expect(image!.baseWorldHeight).toBeCloseTo(14.5, 5);
    expect(image!.scale).toBe(1);
    expect(image!.visible).toBe(true);
  });

  it('permite mover, hacer zoom anclado, cambiar opacidad, voltear, rotar y reajustar', () => {
    const store = useTracingStore.getState();
    store.setImage(
      {
        src: 'https://example.com/pic.png',
        label: 'pic.png',
        naturalWidth: 400,
        naturalHeight: 400,
      },
      board.bounds,
    );

    store.moveImage(2.5, -1.5);
    expect(useTracingStore.getState().image!.centerX).toBeCloseTo(16.5, 5);
    expect(useTracingStore.getState().image!.centerY).toBeCloseTo(12.5, 5);

    // Zoom 2x anclado en (10, 10): el centro debe alejarse al doble desde (10, 10)
    useTracingStore.getState().zoomImage(2, 10, 10);
    expect(useTracingStore.getState().image!.scale).toBeCloseTo(2, 5);
    expect(useTracingStore.getState().image!.centerX).toBeCloseTo(23, 5);
    expect(useTracingStore.getState().image!.centerY).toBeCloseTo(15, 5);

    // Respeta límites de escala (hasta 2000%) y opacidad
    expect(MAX_TRACING_SCALE).toBeGreaterThanOrEqual(20);
    useTracingStore.getState().setScale(12);
    expect(useTracingStore.getState().image!.scale).toBe(12);
    useTracingStore.getState().setScale(999);
    expect(useTracingStore.getState().image!.scale).toBe(MAX_TRACING_SCALE);
    useTracingStore.getState().setScale(0.01);
    expect(useTracingStore.getState().image!.scale).toBe(MIN_TRACING_SCALE);

    useTracingStore.getState().setOpacity(5);
    expect(useTracingStore.getState().image!.opacity).toBe(MAX_TRACING_OPACITY);
    useTracingStore.getState().setOpacity(0);
    expect(useTracingStore.getState().image!.opacity).toBe(MIN_TRACING_OPACITY);

    // Visibilidad, bloqueo, volteo y reset
    useTracingStore.getState().toggleVisible();
    expect(useTracingStore.getState().image!.visible).toBe(false);

    useTracingStore.getState().setAdjusting(false);
    expect(useTracingStore.getState().isAdjusting).toBe(false);

    useTracingStore.getState().toggleFlipX();
    useTracingStore.getState().setRotationDeg(-2.5);
    expect(useTracingStore.getState().image!.flipX).toBe(true);
    expect(useTracingStore.getState().image!.rotationDeg).toBe(-2.5);

    useTracingStore.getState().resetTransform(board.bounds);
    const resetImg = useTracingStore.getState().image!;
    expect(resetImg.centerX).toBe(14);
    expect(resetImg.centerY).toBe(14);
    expect(resetImg.scale).toBe(1);
    expect(resetImg.rotationDeg).toBe(0);
    expect(resetImg.flipX).toBe(false);
  });

  it('rota de forma precisa, normaliza ángulos en (-180, 180] y pivota alrededor de un ancla', () => {
    expect(normalizeRotationDeg(0)).toBe(0);
    expect(normalizeRotationDeg(180)).toBe(180);
    expect(normalizeRotationDeg(-180)).toBe(180);
    expect(normalizeRotationDeg(185)).toBe(-175);
    expect(normalizeRotationDeg(-190)).toBe(170);

    const store = useTracingStore.getState();
    store.setImage(
      {
        src: 'data:image/png;base64,rot',
        label: 'rot.png',
        naturalWidth: 100,
        naturalHeight: 100,
      },
      board.bounds,
    );

    // El centro empieza en (14, 14). Rotando +90° alrededor del ancla (10, 14),
    // el vector (4, 0) debe rotar en sentido horario (Y abajo) a (0, 4) -> centro (10, 18)
    useTracingStore.getState().rotateImage(90, 10, 14);
    const rotated = useTracingStore.getState().image!;
    expect(rotated.rotationDeg).toBe(90);
    expect(rotated.centerX).toBeCloseTo(10, 5);
    expect(rotated.centerY).toBeCloseTo(18, 5);

    // Otro giro de +100° cruza 180° y envuelve a -170°
    useTracingStore.getState().rotateImage(100);
    expect(useTracingStore.getState().image!.rotationDeg).toBe(-170);

    // setScale anclado en (10, 14) conserva el punto bajo el ancla al escalar al doble
    useTracingStore.getState().setScale(2, 10, 14);
    expect(useTracingStore.getState().image!.scale).toBe(2);
    expect(useTracingStore.getState().image!.centerX).toBeCloseTo(10, 5);
    expect(useTracingStore.getState().image!.centerY).toBeCloseTo(22, 5);
  });

  it('limpia imagen y desactiva ajuste al llamar a clearImage', () => {
    useTracingStore
      .getState()
      .setImage(
        { src: 'data:image/png;base64,x', label: 'a.png', naturalWidth: 100, naturalHeight: 100 },
        board.bounds,
      );
    useTracingStore.getState().clearImage();
    expect(useTracingStore.getState().image).toBeNull();
    expect(useTracingStore.getState().isAdjusting).toBe(false);
  });
});
