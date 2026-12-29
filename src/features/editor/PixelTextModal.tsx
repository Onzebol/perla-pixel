import { useEffect, useMemo, useState } from 'react';
import { renderPixelTextToBoard } from '../../domain/drawing';
import { getActiveColorMap, useEditorStore, usePaletteStore } from '../../store';

interface PixelTextModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

export function PixelTextModal({ open, onClose }: PixelTextModalProps) {
  if (!open) return null;
  return <PixelTextDialog onClose={onClose} />;
}

function PixelTextDialog({ onClose }: { readonly onClose: () => void }) {
  const board = useEditorStore((s) => s.board);
  const activeColorId = useEditorStore((s) => s.activeColorId);
  const hasExistingBeads = useEditorStore((s) => Object.keys(s.beads).length > 0);
  const stampBeads = useEditorStore((s) => s.stampBeads);
  const setTool = useEditorStore((s) => s.setTool);

  const activePaletteId = usePaletteStore((s) => s.activePaletteId);
  const customPalettes = usePaletteStore((s) => s.customPalettes);
  const colorMap = useMemo(
    () => getActiveColorMap({ activePaletteId, customPalettes }),
    [activePaletteId, customPalettes],
  );
  const activeColor = colorMap.get(activeColorId);

  const [text, setText] = useState('HOLA');
  const [letterSpacing, setLetterSpacing] = useState(1);
  const [mode, setMode] = useState<'merge' | 'replace'>('merge');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const preview = useMemo(
    () => renderPixelTextToBoard(board, text, activeColorId, { letterSpacing }),
    [activeColorId, board, letterSpacing, text],
  );

  const previewDots = useMemo(() => {
    const list: Array<{ id: string; x: number; y: number }> = [];
    for (const pinId of Object.keys(preview.beads)) {
      const pin = board.pinById.get(pinId);
      if (pin) list.push({ id: pinId, x: pin.x, y: pin.y });
    }
    return list;
  }, [board.pinById, preview.beads]);

  const pad = 1;
  const viewBox = `${board.bounds.minX - pad} ${board.bounds.minY - pad} ${board.bounds.width + pad * 2} ${board.bounds.height + pad * 2}`;
  const isCropped = preview.totalPixels > preview.placedCount;

  const handleApply = () => {
    if (preview.placedCount === 0) return;
    stampBeads(preview.beads, hasExistingBeads ? mode : 'replace');
    setTool('move-design');
    onClose();
  };

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-card pixel-text-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pixel-text-title"
      >
        <div className="modal-header">
          <div>
            <h2 id="pixel-text-title" className="modal-title">
              Escribir texto pixelado
            </h2>
            <p className="modal-subtitle">
              Ideal para nombres, llaveros o carteles. Admite varias líneas, números, ♥ y ★.
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Cerrar texto pixelado"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="pixel-text-form">
          <label className="current-project-name-field">
            <span>Texto (pulsa Intro para 2 líneas)</span>
            <textarea
              className="search-input pixel-text-input"
              aria-label="Texto pixelado a colocar"
              rows={2}
              maxLength={40}
              placeholder="Ej: SOFIA ♥"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </label>

          <div className="pixel-text-options">
            <div className="pixel-text-color-pill">
              <span
                className="bead-swatch bead-swatch-sm"
                style={{ backgroundColor: activeColor?.hex ?? '#182230' }}
                aria-hidden="true"
              />
              <span>Color activo: {activeColor?.name ?? activeColorId}</span>
            </div>

            <div className="segmented-control" role="group" aria-label="Espaciado entre letras">
              <button
                type="button"
                className={`segmented-btn ${letterSpacing === 1 ? 'is-active' : ''}`}
                onClick={() => setLetterSpacing(1)}
              >
                Normal
              </button>
              <button
                type="button"
                className={`segmented-btn ${letterSpacing === 2 ? 'is-active' : ''}`}
                onClick={() => setLetterSpacing(2)}
              >
                Ancho
              </button>
            </div>
          </div>

          {hasExistingBeads && (
            <div className="segmented-control" role="group" aria-label="Cómo colocar el texto">
              <button
                type="button"
                className={`segmented-btn ${mode === 'merge' ? 'is-active' : ''}`}
                onClick={() => setMode('merge')}
              >
                Añadir encima del dibujo
              </button>
              <button
                type="button"
                className={`segmented-btn ${mode === 'replace' ? 'is-active' : ''}`}
                onClick={() => setMode('replace')}
              >
                Reemplazar placa
              </button>
            </div>
          )}

          <div className="pixel-text-preview-box">
            <svg viewBox={viewBox} className="pixel-text-preview-svg" aria-hidden="true">
              {previewDots.map((dot) => (
                <circle
                  key={dot.id}
                  cx={dot.x}
                  cy={dot.y}
                  r="0.45"
                  fill={activeColor?.hex ?? '#182230'}
                />
              ))}
            </svg>
            <div className="pixel-text-meta">
              <span>
                Tamaño:{' '}
                <strong>
                  {preview.width} × {preview.height}
                </strong>{' '}
                pivotes · <strong>{preview.placedCount}</strong> cuentas
              </span>
              {isCropped && (
                <span className="pixel-text-warn">
                  Parte del texto supera los bordes de esta placa (prueba en 2 líneas o una placa
                  más grande).
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={preview.placedCount === 0}
            onClick={handleApply}
          >
            Colocar en la placa
          </button>
        </div>
      </div>
    </div>
  );
}
