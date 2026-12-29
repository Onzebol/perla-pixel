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

export function TracingFloatingBar({ onChangeImage }: TracingFloatingBarProps) {
  const board = useEditorStore((s) => s.board);
  const image = useTracingStore((s) => s.image);
  const isAdjusting = useTracingStore((s) => s.isAdjusting);

  const setAdjusting = useTracingStore((s) => s.setAdjusting);
  const setScale = useTracingStore((s) => s.setScale);
  const setOpacity = useTracingStore((s) => s.setOpacity);
  const toggleVisible = useTracingStore((s) => s.toggleVisible);
  const toggleFlipX = useTracingStore((s) => s.toggleFlipX);
  const resetTransform = useTracingStore((s) => s.resetTransform);
  const clearImage = useTracingStore((s) => s.clearImage);

  if (!image) return null;

  const scalePercent = Math.round(image.scale * 100);
  const opacityPercent = Math.round(image.opacity * 100);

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
          <span>Arrastra para mover · Rueda o pellizca con 2 dedos para zoom</span>
        </div>
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => setAdjusting(false)}
        >
          ✓ Fijar y dibujar
        </button>
      </div>

      <div className="tracing-adjust-controls">
        <label className="tracing-slider-field">
          <span>Zoom ({scalePercent}%)</span>
          <input
            type="range"
            aria-label="Zoom de la imagen de fondo"
            min={MIN_TRACING_SCALE}
            max={MAX_TRACING_SCALE}
            step={0.05}
            value={image.scale}
            onChange={(e) => setScale(Number(e.target.value))}
          />
        </label>

        <label className="tracing-slider-field">
          <span>Opacidad ({opacityPercent}%)</span>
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
            title="Centrar y encajar en la placa"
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
    </div>
  );
}
