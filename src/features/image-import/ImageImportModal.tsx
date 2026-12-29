import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fitBoardToViewport, renderBoard } from '../../canvas';
import {
  convertImageToBeads,
  type BackgroundRemovalMode,
  type SamplingMode,
} from '../../domain/image';
import {
  getActiveColorMap,
  getActivePalette,
  getAvailableColorIdSet,
  useEditorStore,
  usePaletteStore,
} from '../../store';
import { extractClipboardImage } from '../tracing';
import { loadImageFile, type LoadedImage } from './imageLoader';

interface ImageImportModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

export function ImageImportModal({ open, onClose }: ImageImportModalProps) {
  if (!open) return null;
  return <ImageImportDialog onClose={onClose} />;
}

function ImageImportDialog({ onClose }: { readonly onClose: () => void }) {
  const board = useEditorStore((s) => s.board);
  const viewMode = useEditorStore((s) => s.viewMode);
  const boardTheme = useEditorStore((s) => s.boardTheme);
  const showSymbols = useEditorStore((s) => s.showSymbols);
  const loadBeads = useEditorStore((s) => s.loadBeads);

  const activePaletteId = usePaletteStore((s) => s.activePaletteId);
  const customPalettes = usePaletteStore((s) => s.customPalettes);
  const availableColorsByPalette = usePaletteStore((s) => s.availableColorsByPalette);
  const storeOnlyAvailable = usePaletteStore((s) => s.onlyAvailableFilter);

  const activePalette = useMemo(
    () => getActivePalette({ activePaletteId, customPalettes }),
    [activePaletteId, customPalettes],
  );
  const colorMap = useMemo(
    () => getActiveColorMap({ activePaletteId, customPalettes }),
    [activePaletteId, customPalettes],
  );
  const availableSet = useMemo(
    () => getAvailableColorIdSet({ availableColorsByPalette }, activePalette),
    [availableColorsByPalette, activePalette],
  );

  const maxBoardSpan = Math.max(5, Math.round(Math.max(board.bounds.width, board.bounds.height)));

  const [loadedImage, setLoadedImage] = useState<LoadedImage | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [compareOriginal, setCompareOriginal] = useState(false);

  // Conversion parameters (defaults tuned for clean drawings, emojis and sprites)
  const [targetSpan, setTargetSpan] = useState<number>(maxBoardSpan);
  const [cropZoom, setCropZoom] = useState<number>(1);
  const [cropOffsetX, setCropOffsetX] = useState<number>(0);
  const [cropOffsetY, setCropOffsetY] = useState<number>(0);
  const [samplingMode, setSamplingMode] = useState<SamplingMode>('smart');
  const [autoTrim, setAutoTrim] = useState<boolean>(true);
  const [cleanupIsolated, setCleanupIsolated] = useState<boolean>(false);
  const [onlyAvailable, setOnlyAvailable] = useState<boolean>(storeOnlyAvailable);
  const [maxColors, setMaxColors] = useState<number>(0);
  const [ditheringPercent, setDitheringPercent] = useState<number>(0);
  const [backgroundMode, setBackgroundMode] = useState<BackgroundRemovalMode>('auto-corners');
  const [backgroundColorHex, setBackgroundColorHex] = useState<string>('#FFFFFF');
  const [backgroundTolerance, setBackgroundTolerance] = useState<number>(18);
  const [brightness, setBrightness] = useState<number>(0);
  const [contrast, setContrast] = useState<number>(0);
  const [saturation, setSaturation] = useState<number>(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const handleFileSelected = useCallback(
    async (file: File | null | undefined) => {
      if (!file) return;
      setError(null);
      try {
        const loaded = await loadImageFile(file);
        setLoadedImage(loaded);
        setTargetSpan(maxBoardSpan);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo cargar la imagen.');
      }
    },
    [maxBoardSpan],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onPaste = (e: ClipboardEvent) => {
      const extracted = extractClipboardImage(e.clipboardData);
      if (extracted && extracted.kind === 'file') {
        e.preventDefault();
        void handleFileSelected(extracted.file);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('paste', onPaste);
    };
  }, [handleFileSelected, onClose]);

  const candidatePalette = useMemo(() => {
    if (!onlyAvailable) return activePalette.colors;
    const filtered = activePalette.colors.filter((c) => availableSet.has(c.id));
    return filtered.length > 0 ? filtered : activePalette.colors;
  }, [activePalette.colors, availableSet, onlyAvailable]);

  const conversion = useMemo(() => {
    if (!loadedImage) return null;
    return convertImageToBeads(loadedImage.rgba, board, candidatePalette, {
      targetWidth: Math.min(targetSpan, board.bounds.width),
      targetHeight: Math.min(targetSpan, board.bounds.height),
      preserveAspectRatio: true,
      cropZoom,
      cropOffsetX,
      cropOffsetY,
      samplingMode,
      autoTrim,
      cleanupIsolated,
      brightness,
      contrast,
      saturation,
      backgroundMode,
      backgroundColorHex,
      backgroundTolerance,
      maxColors,
      ditheringStrength: ditheringPercent / 100,
    });
  }, [
    autoTrim,
    backgroundColorHex,
    backgroundMode,
    backgroundTolerance,
    board,
    brightness,
    candidatePalette,
    cleanupIsolated,
    contrast,
    cropOffsetX,
    cropOffsetY,
    cropZoom,
    ditheringPercent,
    loadedImage,
    maxColors,
    samplingMode,
    saturation,
    targetSpan,
  ]);

  const colorBreakdown = useMemo(() => {
    if (!conversion) return [];
    const counts = new Map<string, number>();
    for (const colorId of Object.values(conversion.beads)) {
      counts.set(colorId, (counts.get(colorId) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([id, count]) => ({ color: colorMap.get(id), count }))
      .filter((entry): entry is { color: NonNullable<typeof entry.color>; count: number } =>
        Boolean(entry.color),
      )
      .sort((a, b) => b.count - a.count);
  }, [colorMap, conversion]);

  // Draw crisp live bead preview onto preview canvas
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !conversion) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cssWidth = canvas.clientWidth || 340;
    const cssHeight = canvas.clientHeight || 340;
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    canvas.width = Math.floor(cssWidth * dpr);
    canvas.height = Math.floor(cssHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const camera = fitBoardToViewport(board, cssWidth, cssHeight, 14);
    renderBoard(ctx, {
      board,
      beads: conversion.beads,
      palette: colorMap,
      camera,
      viewportWidth: cssWidth,
      viewportHeight: cssHeight,
      viewMode,
      boardTheme,
      showSymbols,
      symmetry: 'none',
    });
  }, [board, boardTheme, colorMap, compareOriginal, conversion, showSymbols, viewMode]);

  const applyStylePreset = (preset: 'drawing' | 'pixel' | 'photo') => {
    if (preset === 'drawing') {
      setSamplingMode('smart');
      setAutoTrim(true);
      setCleanupIsolated(false);
      setBackgroundMode('auto-corners');
      setBackgroundTolerance(18);
      setDitheringPercent(0);
      setMaxColors(0);
      setContrast(8);
      setSaturation(12);
      setBrightness(0);
    } else if (preset === 'pixel') {
      setSamplingMode('nearest');
      setAutoTrim(true);
      setCleanupIsolated(false);
      setBackgroundMode('alpha');
      setDitheringPercent(0);
      setMaxColors(0);
      setContrast(0);
      setSaturation(0);
      setBrightness(0);
    } else {
      setSamplingMode('area');
      setAutoTrim(false);
      setCleanupIsolated(true);
      setBackgroundMode('alpha');
      setDitheringPercent(30);
      setMaxColors(12);
      setContrast(8);
      setSaturation(10);
      setBrightness(0);
    }
  };

  const handleResetAdjustments = () => {
    setCropZoom(1);
    setCropOffsetX(0);
    setCropOffsetY(0);
    setSamplingMode('smart');
    setAutoTrim(true);
    setCleanupIsolated(false);
    setBrightness(0);
    setContrast(0);
    setSaturation(0);
    setBackgroundMode('auto-corners');
    setBackgroundTolerance(18);
    setMaxColors(0);
    setDitheringPercent(0);
    setTargetSpan(maxBoardSpan);
  };

  const handleApplyToEditor = () => {
    if (!conversion) return;
    loadBeads(conversion.beads);
    onClose();
  };

  const savedBeads = conversion ? Math.max(0, board.pins.length - conversion.totalBeads) : 0;
  const sizePresets = useMemo(() => {
    const candidates = [12, 14, 20, 29, maxBoardSpan];
    return Array.from(new Set(candidates.filter((n) => n >= 5 && n <= maxBoardSpan))).sort(
      (a, b) => a - b,
    );
  }, [maxBoardSpan]);

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-card image-import-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="image-import-title"
      >
        <div className="modal-header">
          <div>
            <h2 id="image-import-title" className="modal-title">
              Convertir imagen a abalorios
            </h2>
            <p className="modal-subtitle">
              Procesado 100 % en tu navegador sobre <strong>{board.name}</strong> · Reduce el tamaño
              para usar menos cuentas.
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Cerrar importador de imagen"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="sr-only-input"
          aria-label="Seleccionar archivo de imagen"
          onChange={(e) => {
            void handleFileSelected(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        {error && (
          <div className="import-error" role="alert">
            {error}
          </div>
        )}

        {!loadedImage ? (
          <div
            className={`image-dropzone ${isDraggingFile ? 'is-dragging' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingFile(false);
              void handleFileSelected(e.dataTransfer.files?.[0]);
            }}
          >
            <div className="dropzone-badge" aria-hidden="true">
              PNG · JPG · WebP · GIF
            </div>
            <h3>Arrastra, selecciona o pega (Ctrl+V) una imagen aquí</h3>
            <p>
              Tu imagen nunca se sube a ningún servidor. Se recortan los márgenes vacíos y se
              conservan ojos y detalles antes de pasarla al editor.
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => fileInputRef.current?.click()}
            >
              Elegir imagen del dispositivo
            </button>
          </div>
        ) : (
          <div className="import-workspace">
            <div className="import-preview-col">
              <div className="import-preview-toolbar">
                <div className="segmented-control" role="group" aria-label="Vista previa">
                  <button
                    type="button"
                    className={`segmented-btn ${!compareOriginal ? 'is-active' : ''}`}
                    onClick={() => setCompareOriginal(false)}
                  >
                    Abalorios
                  </button>
                  <button
                    type="button"
                    className={`segmented-btn ${compareOriginal ? 'is-active' : ''}`}
                    onClick={() => setCompareOriginal(true)}
                  >
                    Comparar original
                  </button>
                </div>

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  Cambiar imagen
                </button>
              </div>

              <div className={`import-preview-stage ${compareOriginal ? 'is-split' : ''}`}>
                {compareOriginal && (
                  <div className="import-original-box">
                    <img
                      src={loadedImage.previewUrl}
                      alt={`Original: ${loadedImage.fileName}`}
                      className="import-original-img"
                    />
                    <span className="preview-caption">
                      Original ({loadedImage.naturalWidth}×{loadedImage.naturalHeight} px)
                    </span>
                  </div>
                )}
                <div className="import-canvas-box">
                  <canvas
                    ref={previewCanvasRef}
                    className="import-preview-canvas"
                    aria-label="Vista previa del patrón de abalorios"
                  />
                  <span className="preview-caption">
                    Patrón ({conversion?.totalBeads ?? 0} cuentas)
                  </span>
                </div>
              </div>

              {conversion && (
                <div className="import-stats-strip" aria-live="polite">
                  <div>
                    <strong>{conversion.totalBeads}</strong>
                    <span>cuentas totales</span>
                  </div>
                  <div>
                    <strong>{conversion.usedColorIds.length}</strong>
                    <span>colores</span>
                  </div>
                  <div>
                    <strong>{savedBeads}</strong>
                    <span>pivotes libres</span>
                  </div>
                </div>
              )}

              {colorBreakdown.length > 0 && (
                <div className="import-color-summary">
                  <span className="section-label">Resumen de cuentas necesarias</span>
                  <div className="import-color-pills">
                    {colorBreakdown.map(({ color, count }) => (
                      <span key={color.id} className="import-color-pill">
                        <span
                          className="bead-swatch bead-swatch-sm"
                          style={{ backgroundColor: color.hex }}
                          aria-hidden="true"
                        />
                        <span>{color.name}</span>
                        <strong>{count}</strong>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="import-controls-col">
              <section className="import-control-group">
                <div className="control-header">
                  <label htmlFor="target-span-range">Tamaño máximo (usar menos cuentas)</label>
                  <strong>{targetSpan} pivotes</strong>
                </div>
                <input
                  id="target-span-range"
                  type="range"
                  min={5}
                  max={maxBoardSpan}
                  value={targetSpan}
                  onChange={(e) => setTargetSpan(Number(e.target.value))}
                />
                <div className="preset-chips">
                  {sizePresets.map((size) => (
                    <button
                      key={size}
                      type="button"
                      className={`preset-chip ${targetSpan === size ? 'is-selected-chip' : ''}`}
                      onClick={() => setTargetSpan(size)}
                    >
                      {size === maxBoardSpan ? `Placa completa (${size})` : `${size} cuentas`}
                    </button>
                  ))}
                </div>
              </section>

              <section className="import-control-group">
                <div className="control-header">
                  <span>Recorte y encuadre</span>
                  <button
                    type="button"
                    className="link-reset-btn"
                    onClick={() => {
                      setCropZoom(1);
                      setCropOffsetX(0);
                      setCropOffsetY(0);
                    }}
                  >
                    Centrar
                  </button>
                </div>
                <label className="slider-row">
                  <span>Zoom ({cropZoom.toFixed(1)}×)</span>
                  <input
                    type="range"
                    min={1}
                    max={3}
                    step={0.1}
                    value={cropZoom}
                    onChange={(e) => setCropZoom(Number(e.target.value))}
                  />
                </label>
                {cropZoom > 1 && (
                  <>
                    <label className="slider-row">
                      <span>Horizontal</span>
                      <input
                        type="range"
                        min={-1}
                        max={1}
                        step={0.05}
                        value={cropOffsetX}
                        onChange={(e) => setCropOffsetX(Number(e.target.value))}
                      />
                    </label>
                    <label className="slider-row">
                      <span>Vertical</span>
                      <input
                        type="range"
                        min={-1}
                        max={1}
                        step={0.05}
                        value={cropOffsetY}
                        onChange={(e) => setCropOffsetY(Number(e.target.value))}
                      />
                    </label>
                  </>
                )}
              </section>

              <section className="import-control-group">
                <span className="section-label">Ajuste rápido según tipo de imagen</span>
                <div className="preset-chips">
                  <button
                    type="button"
                    className={`preset-chip ${samplingMode === 'smart' ? 'is-selected-chip' : ''}`}
                    onClick={() => applyStylePreset('drawing')}
                  >
                    Dibujo / Emoji
                  </button>
                  <button
                    type="button"
                    className={`preset-chip ${samplingMode === 'nearest' ? 'is-selected-chip' : ''}`}
                    onClick={() => applyStylePreset('pixel')}
                  >
                    Pixel art
                  </button>
                  <button
                    type="button"
                    className={`preset-chip ${samplingMode === 'area' ? 'is-selected-chip' : ''}`}
                    onClick={() => applyStylePreset('photo')}
                  >
                    Foto
                  </button>
                </div>

                <label className="inventory-filter-check">
                  <input
                    type="checkbox"
                    checked={autoTrim}
                    onChange={(e) => setAutoTrim(e.target.checked)}
                  />
                  <span>Recortar márgenes vacíos automáticamente</span>
                </label>

                <label className="inventory-filter-check">
                  <input
                    type="checkbox"
                    checked={cleanupIsolated}
                    onChange={(e) => setCleanupIsolated(e.target.checked)}
                  />
                  <span>Limpiar cuentas de ruido sueltas</span>
                </label>
              </section>

              <section className="import-control-group">
                <span className="section-label">Paleta y estilo</span>
                <label className="inventory-filter-check">
                  <input
                    type="checkbox"
                    checked={onlyAvailable}
                    onChange={(e) => setOnlyAvailable(e.target.checked)}
                  />
                  <span>
                    Usar solo mis colores disponibles ({availableSet.size} de{' '}
                    {activePalette.colors.length})
                  </span>
                </label>

                <div className="segmented-control" role="group" aria-label="Modo de muestreo">
                  <button
                    type="button"
                    className={`segmented-btn ${samplingMode === 'smart' ? 'is-active' : ''}`}
                    onClick={() => setSamplingMode('smart')}
                  >
                    Inteligente
                  </button>
                  <button
                    type="button"
                    className={`segmented-btn ${samplingMode === 'area' ? 'is-active' : ''}`}
                    onClick={() => setSamplingMode('area')}
                  >
                    Promedio
                  </button>
                  <button
                    type="button"
                    className={`segmented-btn ${samplingMode === 'nearest' ? 'is-active' : ''}`}
                    onClick={() => setSamplingMode('nearest')}
                  >
                    Pixel art
                  </button>
                </div>

                <label className="slider-row">
                  <span>Máximo colores ({maxColors === 0 ? 'Sin límite' : maxColors})</span>
                  <input
                    type="range"
                    min={0}
                    max={16}
                    step={1}
                    value={maxColors}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setMaxColors(v === 1 ? 2 : v);
                    }}
                  />
                </label>

                <label className="slider-row">
                  <span>Dithering ({ditheringPercent}%)</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={10}
                    value={ditheringPercent}
                    onChange={(e) => setDitheringPercent(Number(e.target.value))}
                  />
                </label>
              </section>

              <section className="import-control-group">
                <span className="section-label">Quitar fondo y ajustes</span>
                <div className="segmented-control" role="group" aria-label="Eliminación de fondo">
                  <button
                    type="button"
                    className={`segmented-btn ${backgroundMode === 'alpha' ? 'is-active' : ''}`}
                    onClick={() => setBackgroundMode('alpha')}
                  >
                    Transparencia
                  </button>
                  <button
                    type="button"
                    className={`segmented-btn ${backgroundMode === 'auto-corners' ? 'is-active' : ''}`}
                    onClick={() => setBackgroundMode('auto-corners')}
                  >
                    Auto bordes
                  </button>
                  <button
                    type="button"
                    className={`segmented-btn ${backgroundMode === 'color' ? 'is-active' : ''}`}
                    onClick={() => setBackgroundMode('color')}
                  >
                    Elegir color
                  </button>
                </div>

                {backgroundMode !== 'alpha' && (
                  <div className="bg-removal-row">
                    {backgroundMode === 'color' && (
                      <input
                        type="color"
                        aria-label="Color de fondo a eliminar"
                        value={backgroundColorHex}
                        onChange={(e) => setBackgroundColorHex(e.target.value.toUpperCase())}
                        className="color-picker-input"
                      />
                    )}
                    <label className="slider-row bg-tolerance-slider">
                      <span>Tolerancia ({backgroundTolerance})</span>
                      <input
                        type="range"
                        min={4}
                        max={50}
                        value={backgroundTolerance}
                        onChange={(e) => setBackgroundTolerance(Number(e.target.value))}
                      />
                    </label>
                  </div>
                )}

                <label className="slider-row">
                  <span>Brillo ({brightness > 0 ? `+${brightness}` : brightness})</span>
                  <input
                    type="range"
                    min={-60}
                    max={60}
                    value={brightness}
                    onChange={(e) => setBrightness(Number(e.target.value))}
                  />
                </label>
                <label className="slider-row">
                  <span>Contraste ({contrast > 0 ? `+${contrast}` : contrast})</span>
                  <input
                    type="range"
                    min={-60}
                    max={60}
                    value={contrast}
                    onChange={(e) => setContrast(Number(e.target.value))}
                  />
                </label>
                <label className="slider-row">
                  <span>Saturación ({saturation > 0 ? `+${saturation}` : saturation})</span>
                  <input
                    type="range"
                    min={-80}
                    max={80}
                    value={saturation}
                    onChange={(e) => setSaturation(Number(e.target.value))}
                  />
                </label>
              </section>
            </div>
          </div>
        )}

        <div className="picker-summary-bar">
          <div className="picker-summary-info">
            {loadedImage ? (
              <>
                <strong>{loadedImage.fileName}</strong>
                <span>
                  {conversion?.totalBeads ?? 0} abalorios · {activePalette.name}
                </span>
              </>
            ) : (
              <span>Selecciona una imagen local para ver la vista previa</span>
            )}
          </div>
          <div className="modal-actions">
            {loadedImage && (
              <button type="button" className="btn btn-secondary" onClick={handleResetAdjustments}>
                Restablecer
              </button>
            )}
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancelar
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={!conversion || conversion.totalBeads === 0}
              onClick={handleApplyToEditor}
            >
              Abrir en el editor
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
