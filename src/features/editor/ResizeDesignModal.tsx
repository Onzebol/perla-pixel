import { useEffect, useMemo, useRef, useState } from 'react';
import { fitBoardToViewport, renderBoard } from '../../canvas';
import { getBeadsBounds, resizeBeadsOnBoard, type ResizeDesignMode } from '../../domain/drawing';
import { getActiveColorMap, useEditorStore, usePaletteStore } from '../../store';

interface ResizeDesignModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

const SCALE_PRESETS: readonly number[] = [50, 65, 75, 85, 100, 125, 150];

export function ResizeDesignModal({ open, onClose }: ResizeDesignModalProps) {
  if (!open) return null;
  return <ResizeDesignDialog onClose={onClose} />;
}

function ResizeDesignDialog({ onClose }: { readonly onClose: () => void }) {
  const board = useEditorStore((s) => s.board);
  const beads = useEditorStore((s) => s.beads);
  const viewMode = useEditorStore((s) => s.viewMode);
  const boardTheme = useEditorStore((s) => s.boardTheme);
  const showSymbols = useEditorStore((s) => s.showSymbols);
  const loadBeads = useEditorStore((s) => s.loadBeads);

  const activePaletteId = usePaletteStore((s) => s.activePaletteId);
  const customPalettes = usePaletteStore((s) => s.customPalettes);
  const colorMap = useMemo(
    () => getActiveColorMap({ activePaletteId, customPalettes }),
    [activePaletteId, customPalettes],
  );
  const colorHexMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const [id, color] of colorMap.entries()) {
      m.set(id, color.hex);
    }
    return m;
  }, [colorMap]);

  const srcBounds = useMemo(() => getBeadsBounds(board, beads), [beads, board]);
  const srcW = srcBounds?.width ?? 1;
  const srcH = srcBounds?.height ?? 1;
  const maxBoardW = Math.max(1, Math.round(board.bounds.width));
  const maxBoardH = Math.max(1, Math.round(board.bounds.height));

  // Default to 75% (or current size if already tiny) so savings are visible immediately
  const initialPercent = srcW >= 6 || srcH >= 6 ? 75 : 100;
  const [scalePercent, setScalePercent] = useState<number>(initialPercent);
  const [keepAspect, setKeepAspect] = useState<boolean>(true);
  const [targetW, setTargetW] = useState<number>(
    Math.max(1, Math.min(maxBoardW, Math.round((srcW * initialPercent) / 100))),
  );
  const [targetH, setTargetH] = useState<number>(
    Math.max(1, Math.min(maxBoardH, Math.round((srcH * initialPercent) / 100))),
  );
  const [mode, setMode] = useState<ResizeDesignMode>('dominant');
  const [centerOnBoard, setCenterOnBoard] = useState<boolean>(true);
  const [showOriginal, setShowOriginal] = useState<boolean>(false);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const applyScalePercent = (pct: number) => {
    const clamped = Math.max(25, Math.min(200, Math.round(pct)));
    setScalePercent(clamped);
    setTargetW(Math.max(1, Math.min(maxBoardW, Math.round((srcW * clamped) / 100))));
    setTargetH(Math.max(1, Math.min(maxBoardH, Math.round((srcH * clamped) / 100))));
  };

  const handleWidthChange = (nextW: number) => {
    const w = Math.max(1, Math.min(maxBoardW, Math.round(nextW)));
    setTargetW(w);
    const pct = Math.max(25, Math.min(200, Math.round((w / srcW) * 100)));
    setScalePercent(pct);
    if (keepAspect) {
      setTargetH(Math.max(1, Math.min(maxBoardH, Math.round((srcH * w) / srcW))));
    }
  };

  const handleHeightChange = (nextH: number) => {
    const h = Math.max(1, Math.min(maxBoardH, Math.round(nextH)));
    setTargetH(h);
    const pct = Math.max(25, Math.min(200, Math.round((h / srcH) * 100)));
    setScalePercent(pct);
    if (keepAspect) {
      setTargetW(Math.max(1, Math.min(maxBoardW, Math.round((srcW * h) / srcH))));
    }
  };

  const resized = useMemo(
    () =>
      resizeBeadsOnBoard(board, beads, {
        targetWidth: targetW,
        targetHeight: targetH,
        centerOnBoard,
        mode,
        colorHexMap,
      }),
    [beads, board, centerOnBoard, colorHexMap, mode, targetH, targetW],
  );

  // Render live canvas preview matching the user's active view mode & board background
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cssWidth = canvas.clientWidth || 300;
    const cssHeight = canvas.clientHeight || 260;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = Math.floor(cssWidth * dpr);
    canvas.height = Math.floor(cssHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const camera = fitBoardToViewport(board, cssWidth, cssHeight, 14);
    renderBoard(ctx, {
      board,
      beads: showOriginal ? beads : resized.beads,
      palette: colorMap,
      camera,
      viewportWidth: cssWidth,
      viewportHeight: cssHeight,
      viewMode,
      boardTheme,
      showSymbols,
      symmetry: 'none',
    });
  }, [beads, board, boardTheme, colorMap, resized.beads, showOriginal, showSymbols, viewMode]);

  const handleApply = () => {
    if (resized.totalBeads === 0) return;
    loadBeads(resized.beads);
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
        className="modal-card resize-design-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="resize-design-title"
      >
        <div className="modal-header">
          <div>
            <h2 id="resize-design-title" className="modal-title">
              Redimensionar diseño (ahorrar abalorios)
            </h2>
            <p className="modal-subtitle">
              Reduce o amplía el dibujo actual sobre <strong>{board.name}</strong>. Siempre podrás
              deshacer el cambio con Ctrl+Z.
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Cerrar redimensionado"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="resize-design-body">
          <div className="resize-preview-col">
            <div className="resize-preview-head">
              <div className="segmented-control" role="group" aria-label="Comparar resultado">
                <button
                  type="button"
                  className={`segmented-btn ${!showOriginal ? 'is-active' : ''}`}
                  aria-pressed={!showOriginal}
                  onClick={() => setShowOriginal(false)}
                >
                  Nuevo ({resized.totalBeads})
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${showOriginal ? 'is-active' : ''}`}
                  aria-pressed={showOriginal}
                  onClick={() => setShowOriginal(true)}
                >
                  Original ({resized.originalBeads})
                </button>
              </div>
            </div>

            <div className="resize-canvas-frame">
              <canvas
                ref={previewCanvasRef}
                className="resize-preview-canvas"
                aria-label="Vista previa del diseño redimensionado"
              />
            </div>

            <div
              className={`resize-savings-banner ${
                resized.savedBeads > 0
                  ? 'is-saving'
                  : resized.savedBeads < 0
                    ? 'is-growing'
                    : 'is-neutral'
              }`}
              aria-live="polite"
            >
              <div className="resize-savings-nums">
                <span>
                  Antes: <strong>{resized.originalBeads}</strong> ({srcW}×{srcH})
                </span>
                <span>→</span>
                <span>
                  Ahora: <strong>{resized.totalBeads}</strong> ({resized.width}×{resized.height})
                </span>
              </div>
              <strong className="resize-savings-pill">
                {resized.savedBeads > 0
                  ? `Ahorras ${resized.savedBeads} abalorios (−${resized.savedPercent} %)`
                  : resized.savedBeads < 0
                    ? `+${Math.abs(resized.savedBeads)} abalorios (+${Math.abs(resized.savedPercent)} %)`
                    : 'Mismo número de abalorios'}
              </strong>
            </div>
          </div>

          <div className="resize-controls-col">
            <section className="import-control-group">
              <div className="control-header">
                <label htmlFor="resize-scale-range">Escala del diseño</label>
                <strong>{scalePercent} %</strong>
              </div>
              <input
                id="resize-scale-range"
                type="range"
                min={25}
                max={200}
                step={5}
                value={scalePercent}
                onChange={(e) => applyScalePercent(Number(e.target.value))}
              />
              <div className="preset-chips">
                {SCALE_PRESETS.map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    className={`preset-chip ${scalePercent === pct ? 'is-selected-chip' : ''}`}
                    onClick={() => applyScalePercent(pct)}
                  >
                    {pct} %
                  </button>
                ))}
              </div>
            </section>

            <section className="import-control-group">
              <span className="section-label">Tamaño exacto en cuentas</span>
              <div className="resize-dims-grid">
                <label className="subconfig-field">
                  <span>Ancho (1–{maxBoardW})</span>
                  <input
                    type="number"
                    aria-label="Nuevo ancho en cuentas"
                    min={1}
                    max={maxBoardW}
                    value={targetW}
                    onChange={(e) => handleWidthChange(Number(e.target.value))}
                  />
                </label>
                <label className="subconfig-field">
                  <span>Alto (1–{maxBoardH})</span>
                  <input
                    type="number"
                    aria-label="Nuevo alto en cuentas"
                    min={1}
                    max={maxBoardH}
                    value={targetH}
                    onChange={(e) => handleHeightChange(Number(e.target.value))}
                  />
                </label>
              </div>
              <label className="inventory-filter-check">
                <input
                  type="checkbox"
                  checked={keepAspect}
                  onChange={(e) => setKeepAspect(e.target.checked)}
                />
                <span>Mantener proporción original</span>
              </label>
              <label className="inventory-filter-check">
                <input
                  type="checkbox"
                  checked={centerOnBoard}
                  onChange={(e) => setCenterOnBoard(e.target.checked)}
                />
                <span>Centrar en la placa</span>
              </label>
            </section>

            <section className="import-control-group">
              <span className="section-label">Modo de adaptación</span>
              <div className="segmented-control" role="group" aria-label="Modo de redimensionado">
                <button
                  type="button"
                  className={`segmented-btn ${mode === 'dominant' ? 'is-active' : ''}`}
                  aria-pressed={mode === 'dominant'}
                  onClick={() => setMode('dominant')}
                >
                  Inteligente (bordes)
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${mode === 'nearest' ? 'is-active' : ''}`}
                  aria-pressed={mode === 'nearest'}
                  onClick={() => setMode('nearest')}
                >
                  Exacto (pixel art)
                </button>
              </div>
            </section>
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={resized.totalBeads === 0}
            onClick={handleApply}
          >
            Aplicar redimensionado
          </button>
        </div>
      </div>
    </div>
  );
}
