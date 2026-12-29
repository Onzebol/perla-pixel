import {
  MAX_TRACING_OPACITY,
  MAX_TRACING_SCALE,
  MIN_TRACING_OPACITY,
  MIN_TRACING_SCALE,
  useEditorStore,
  useTracingStore,
} from '../../store';

interface TracingFloatingBarProps {
  readonly onChangeImage: () => void;
}

const MIN_LOG_SCALE = Math.log2(MIN_TRACING_SCALE);
const MAX_LOG_SCALE = Math.log2(MAX_TRACING_SCALE);

function formatDegrees(deg: number): string {
  const rounded = Math.round(deg * 10) / 10;
  const formatted = Number.isInteger(rounded)
    ? String(rounded)
    : rounded.toFixed(1).replace('.', ',');
  return `${formatted}°`;
}

export function TracingFloatingBar({ onChangeImage }: TracingFloatingBarProps) {
  const board = useEditorStore((s) => s.board);
  const image = useTracingStore((s) => s.image);
  const isAdjusting = useTracingStore((s) => s.isAdjusting);

  const setAdjusting = useTracingStore((s) => s.setAdjusting);
  const setScale = useTracingStore((s) => s.setScale);
  const zoomImage = useTracingStore((s) => s.zoomImage);
  const setRotationDeg = useTracingStore((s) => s.setRotationDeg);
  const rotateImage = useTracingStore((s) => s.rotateImage);
  const setOpacity = useTracingStore((s) => s.setOpacity);
  const toggleVisible = useTracingStore((s) => s.toggleVisible);
  const toggleFlipX = useTracingStore((s) => s.toggleFlipX);
  const resetTransform = useTracingStore((s) => s.resetTransform);
  const clearImage = useTracingStore((s) => s.clearImage);

  if (!image) return null;

  const scalePercent = Math.round(image.scale * 100);
  const opacityPercent = Math.round(image.opacity * 100);
  const logScaleValue = Math.log2(Math.max(MIN_TRACING_SCALE, image.scale));

  if (!isAdjusting) {
    return (
      <div className="tracing-pill" role="region" aria-label="Controles rápidos de calco">
        <button
          type="button"
          className={`tracing-chip ${!image.visible ? 'is-muted' : ''}`}
          aria-pressed={image.visible}
          onClick={toggleVisible}
        >
          {image.visible ? 'Ocultar fondo' : 'Mostrar fondo'}
        </button>

        <label className="tracing-inline-slider" title="Opacidad de la imagen de fondo">
          <span className="tracing-slider-label">{opacityPercent}%</span>
          <input
            type="range"
            aria-label="Opacidad del fondo"
            min={MIN_TRACING_OPACITY}
            max={MAX_TRACING_OPACITY}
            step={0.05}
            value={image.opacity}
            onChange={(e) => setOpacity(Number(e.target.value))}
          />
        </label>

        <button type="button" className="tracing-chip is-accent" onClick={() => setAdjusting(true)}>
          Ajustar fondo
        </button>

        <button
          type="button"
          className="tracing-chip-icon"
          aria-label="Quitar imagen de calco"
          title="Quitar imagen de calco"
          onClick={clearImage}
        >
          ✕
        </button>
      </div>
    );
  }

  return (
    <div className="tracing-adjust-bar" role="region" aria-label="Ajustar imagen de fondo">
      <div className="tracing-adjust-head">
        <div className="tracing-adjust-title">
          <strong>Ajustando fondo: {image.label}</strong>
          <span>Arrastra para mover · Rueda o 2 dedos para zoom y rotar</span>
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => setAdjusting(false)}
        >
          ✓ Fijar y dibujar
        </button>
      </div>

      <div className="tracing-adjust-sliders">
        <div className="tracing-slider-field">
          <div className="tracing-slider-head">
            <span>Zoom ({scalePercent}%)</span>
            <div className="tracing-mini-btns">
              <button
                type="button"
                className="tracing-mini-btn"
                aria-label="Alejar imagen de fondo"
                title="Alejar fondo"
                disabled={image.scale <= MIN_TRACING_SCALE}
                onClick={() => zoomImage(1 / 1.2)}
              >
                −
              </button>
              <button
                type="button"
                className="tracing-mini-btn"
                aria-label="Acercar imagen de fondo"
                title="Acercar fondo"
                disabled={image.scale >= MAX_TRACING_SCALE}
                onClick={() => zoomImage(1.2)}
              >
                +
              </button>
            </div>
          </div>
          <input
            type="range"
            aria-label="Zoom de la imagen de fondo"
            min={MIN_LOG_SCALE}
            max={MAX_LOG_SCALE}
            step={0.02}
            value={logScaleValue}
            onChange={(e) => setScale(2 ** Number(e.target.value))}
          />
        </div>

        <div className="tracing-slider-field tracing-rotation-field">
          <div className="tracing-slider-head">
            <span>Rotación ({formatDegrees(image.rotationDeg)})</span>
            <div className="tracing-mini-btns">
              <button
                type="button"
                className="tracing-mini-btn"
                aria-label="Girar 90 grados a la izquierda"
                title="Girar 90° izquierda"
                onClick={() => rotateImage(-90)}
              >
                ↺
              </button>
              <button
                type="button"
                className="tracing-mini-btn"
                aria-label="Enderezar 1 grado a la izquierda"
                title="−1°"
                onClick={() => rotateImage(-1)}
              >
                −1°
              </button>
              <button
                type="button"
                className="tracing-mini-btn"
                aria-label="Enderezar imagen a 0 grados"
                title="Dejar recta (0°)"
                disabled={image.rotationDeg === 0}
                onClick={() => setRotationDeg(0)}
              >
                0°
              </button>
              <button
                type="button"
                className="tracing-mini-btn"
                aria-label="Enderezar 1 grado a la derecha"
                title="+1°"
                onClick={() => rotateImage(1)}
              >
                +1°
              </button>
              <button
                type="button"
                className="tracing-mini-btn"
                aria-label="Girar 90 grados a la derecha"
                title="Girar 90° derecha"
                onClick={() => rotateImage(90)}
              >
                ↻
              </button>
            </div>
          </div>
          <input
            type="range"
            aria-label="Rotación de la imagen de fondo"
            min={-180}
            max={180}
            step={0.5}
            value={image.rotationDeg}
            onChange={(e) => setRotationDeg(Number(e.target.value))}
          />
        </div>

        <label className="tracing-slider-field">
          <div className="tracing-slider-head">
            <span>Opacidad ({opacityPercent}%)</span>
          </div>
          <input
            type="range"
            aria-label="Opacidad de la imagen de fondo"
            min={MIN_TRACING_OPACITY}
            max={MAX_TRACING_OPACITY}
            step={0.05}
            value={image.opacity}
            onChange={(e) => setOpacity(Number(e.target.value))}
          />
        </label>
      </div>

      <div className="tracing-adjust-actions">
        <button
          type="button"
          className="tracing-chip"
          title="Voltear horizontalmente"
          onClick={toggleFlipX}
        >
          ⇄ Voltear
        </button>
        <button
          type="button"
          className="tracing-chip"
          title="Centrar, encajar y enderezar en la placa"
          onClick={() => resetTransform(board.bounds)}
        >
          Centrar
        </button>
        <button type="button" className="tracing-chip" onClick={onChangeImage}>
          Cambiar
        </button>
        <button type="button" className="tracing-chip is-danger" onClick={clearImage}>
          Quitar
        </button>
      </div>
    </div>
  );
}
