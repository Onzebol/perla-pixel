import { useEffect, useMemo, useRef, useState } from 'react';
import { renderBoardToPngDataUrl, triggerFileDownload } from '../../canvas';
import { BEAD_SIZE_LABELS, formatDimensionsCm, getPhysicalDimensions } from '../../domain/boards';
import type { ViewMode } from '../../domain/drawing';
import {
  buildCalibrationRulerSvgMm,
  buildPrintTileSvgMm,
  buildShareUrl,
  computePrintLayout,
  encodeProjectToShareToken,
  MAX_RECOMMENDED_SHARE_URL_LENGTH,
  sanitizeFilename,
} from '../../domain/project';
import {
  getActiveColorMap,
  getActivePalette,
  useEditorStore,
  usePaletteStore,
  useProjectsStore,
} from '../../store';
import { buildPrintableHtmlDocument, openPrintTemplateWindow } from './printDocument';

export type ExportTab = 'share' | 'png' | 'print';

interface ExportPrintModalProps {
  readonly open: boolean;
  readonly initialTab?: ExportTab;
  readonly onClose: () => void;
}

export function ExportPrintModal({ open, initialTab = 'share', onClose }: ExportPrintModalProps) {
  if (!open) return null;
  return <ExportPrintDialog initialTab={initialTab} onClose={onClose} />;
}

function ExportPrintDialog({
  initialTab,
  onClose,
}: {
  readonly initialTab: ExportTab;
  readonly onClose: () => void;
}) {
  const board = useEditorStore((s) => s.board);
  const boardConfig = useEditorStore((s) => s.boardConfig);
  const beadSize = useEditorStore((s) => s.beadSize);
  const beads = useEditorStore((s) => s.beads);
  const editorViewMode = useEditorStore((s) => s.viewMode);
  const editorShowSymbols = useEditorStore((s) => s.showSymbols);

  const activePaletteId = usePaletteStore((s) => s.activePaletteId);
  const customPalettes = usePaletteStore((s) => s.customPalettes);
  const projectName = useProjectsStore((s) => s.currentProjectName);

  const activePalette = useMemo(
    () => getActivePalette({ activePaletteId, customPalettes }),
    [activePaletteId, customPalettes],
  );
  const colorMap = useMemo(
    () => getActiveColorMap({ activePaletteId, customPalettes }),
    [activePaletteId, customPalettes],
  );

  const [tab, setTab] = useState<ExportTab>(initialTab);

  // Share tab state
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // PNG tab state
  const [pngViewMode, setPngViewMode] = useState<ViewMode>(editorViewMode);
  const [pngShowSymbols, setPngShowSymbols] = useState<boolean>(editorShowSymbols);
  const [pngIncludeLegend, setPngIncludeLegend] = useState<boolean>(true);

  // Print 1:1 tab state
  const [printColorMode, setPrintColorMode] = useState<'color' | 'bw'>('color');
  const [printShowSymbols, setPrintShowSymbols] = useState<boolean>(false);
  const [printShowEmptyPins, setPrintShowEmptyPins] = useState<boolean>(true);
  const [printIncludeSummary, setPrintIncludeSummary] = useState<boolean>(true);
  const [printError, setPrintError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const beadCount = Object.keys(beads).length;
  const dimsLabel = formatDimensionsCm(getPhysicalDimensions(board, beadSize));

  const shareUrl = useMemo(() => {
    const token = encodeProjectToShareToken({
      boardConfig,
      beadSize,
      palette: activePalette,
      beads,
    });
    const baseHref =
      typeof window !== 'undefined'
        ? `${window.location.origin}${import.meta.env.BASE_URL}`
        : 'https://onzebol.github.io/perla-pixel/';
    return buildShareUrl(baseHref, token);
  }, [activePalette, beadSize, beads, boardConfig]);

  const sharePngPreviewUrl = useMemo(() => {
    if (tab !== 'share' && tab !== 'png') return null;
    return renderBoardToPngDataUrl({
      board,
      beads,
      colorMap,
      beadSize,
      projectName,
      viewMode: tab === 'png' ? pngViewMode : editorViewMode,
      showSymbols: tab === 'png' ? pngShowSymbols : editorShowSymbols,
      includeLegend: tab === 'png' ? pngIncludeLegend : true,
    });
  }, [
    beadSize,
    beads,
    board,
    colorMap,
    editorShowSymbols,
    editorViewMode,
    pngIncludeLegend,
    pngShowSymbols,
    pngViewMode,
    projectName,
    tab,
  ]);

  const pngPreviewUrl = tab === 'png' ? sharePngPreviewUrl : null;

  const printLayout = useMemo(() => computePrintLayout(board, beadSize), [board, beadSize]);

  const firstTilePreviewSvg = useMemo(() => {
    if (tab !== 'print' || printLayout.tiles.length === 0) return '';
    return buildPrintTileSvgMm(printLayout, printLayout.tiles[0], board, beads, colorMap, {
      colorMode: printColorMode,
      showSymbols: printShowSymbols,
      showEmptyPins: printShowEmptyPins,
      includeSummarySheet: printIncludeSummary,
    });
  }, [
    beads,
    board,
    colorMap,
    printColorMode,
    printIncludeSummary,
    printLayout,
    printShowEmptyPins,
    printShowSymbols,
    tab,
  ]);

  const rulerSvg = useMemo(() => buildCalibrationRulerSvgMm(), []);

  const isVeryLong = shareUrl.length > MAX_RECOMMENDED_SHARE_URL_LENGTH;
  const canNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  const handleCopyUrl = async () => {
    setCopyError(null);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
      } else if (inputRef.current) {
        inputRef.current.select();
        document.execCommand('copy');
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      inputRef.current?.select();
      setCopyError('No se pudo copiar automáticamente. Selecciona y copia el enlace manualmente.');
    }
  };

  const shareMessageText = `Mira mi diseño «${projectName}» (${beadCount} abalorios · ${board.name}) en Perla Pixel:\n${shareUrl}`;
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(shareMessageText)}`;

  const handleNativeShareWithImage = async () => {
    if (!canNativeShare) return;
    try {
      if (sharePngPreviewUrl && typeof navigator.canShare === 'function') {
        const resp = await fetch(sharePngPreviewUrl);
        const blob = await resp.blob();
        const file = new File([blob], `${sanitizeFilename(projectName)}.png`, {
          type: 'image/png',
        });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: `${projectName} — Perla Pixel`,
            text: shareMessageText,
            files: [file],
          });
          return;
        }
      }
      await navigator.share({
        title: `${projectName} — Perla Pixel`,
        text: `Mira mi diseño «${projectName}» (${beadCount} abalorios · ${board.name}):`,
        url: shareUrl,
      });
    } catch {
      // Dismissed
    }
  };

  const handleDownloadPng = () => {
    const dataUrl =
      pngPreviewUrl ??
      renderBoardToPngDataUrl({
        board,
        beads,
        colorMap,
        beadSize,
        projectName,
        viewMode: pngViewMode,
        showSymbols: pngShowSymbols,
        includeLegend: pngIncludeLegend,
      });
    if (!dataUrl) return;
    triggerFileDownload(dataUrl, `${sanitizeFilename(projectName)}.png`);
  };

  const handlePrint1to1 = () => {
    setPrintError(null);
    const html = buildPrintableHtmlDocument({
      projectName,
      board,
      beadSize,
      beads,
      colorMap,
      options: {
        colorMode: printColorMode,
        showSymbols: printShowSymbols,
        showEmptyPins: printShowEmptyPins,
        includeSummarySheet: printIncludeSummary,
      },
    });
    const opened = openPrintTemplateWindow(html);
    if (!opened) {
      setPrintError(
        'El navegador bloqueó la ventana de impresión. Permite ventanas emergentes para este sitio e inténtalo de nuevo.',
      );
    }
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
        className="modal-card export-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-modal-title"
      >
        <div className="modal-header">
          <div>
            <h2 id="export-modal-title" className="modal-title">
              Compartir, exportar e imprimir 1:1
            </h2>
            <p className="modal-subtitle">
              {board.name} · {BEAD_SIZE_LABELS[beadSize].name} · {dimsLabel} · {beadCount} cuentas
            </p>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            aria-label="Cerrar ventana de exportación"
            onClick={onClose}
          >
            ✕
          </button>
        </div>

        <div className="category-tabs" role="tablist" aria-label="Opciones de exportación">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'share'}
            className={`category-tab ${tab === 'share' ? 'is-active' : ''}`}
            onClick={() => setTab('share')}
          >
            Compartir enlace
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'png'}
            className={`category-tab ${tab === 'png' ? 'is-active' : ''}`}
            onClick={() => setTab('png')}
          >
            Exportar PNG
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'print'}
            className={`category-tab ${tab === 'print' ? 'is-active' : ''}`}
            onClick={() => setTab('print')}
          >
            Imprimir 1:1 (PDF)
          </button>
        </div>

        {tab === 'share' && (
          <div className="export-tab-panel">
            <div className="share-summary-box">
              <strong>Enlace autocontenido sin base de datos</strong>
              <span>
                {activePalette.name} · {shareUrl.length.toLocaleString('es-ES')} caracteres
              </span>
            </div>

            {isVeryLong && (
              <div className="share-warning" role="alert">
                Este diseño es muy grande ({shareUrl.length.toLocaleString('es-ES')} caracteres).
                Algunas apps pueden recortarlo; en ese caso te recomendamos exportar el archivo{' '}
                <code>.perlapixel</code> desde «Proyectos».
              </div>
            )}

            {copyError && (
              <div className="import-error" role="alert">
                {copyError}
              </div>
            )}

            <div className="share-url-row">
              <input
                ref={inputRef}
                type="text"
                readOnly
                className="search-input share-url-input"
                aria-label="Enlace para compartir el diseño"
                value={shareUrl}
                onFocus={(e) => e.currentTarget.select()}
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handleCopyUrl()}
              >
                {copied ? '✓ Copiado' : 'Copiar enlace'}
              </button>
            </div>

            {sharePngPreviewUrl && (
              <div className="share-card-preview">
                <img
                  src={sharePngPreviewUrl}
                  alt={`Vista previa de ${projectName}`}
                  className="share-card-thumb"
                />
                <div className="share-card-actions">
                  <strong>Enviar con imagen por WhatsApp</strong>
                  <span>
                    En móvil adjunta automáticamente la imagen PNG de tu diseño junto al enlace. En
                    escritorio puedes abrir WhatsApp o descargar la imagen para pegarla.
                  </span>
                  <div className="share-whatsapp-buttons">
                    {canNativeShare && (
                      <button
                        type="button"
                        className="btn btn-whatsapp btn-sm"
                        onClick={() => void handleNativeShareWithImage()}
                      >
                        Compartir imagen + enlace
                      </button>
                    )}
                    <a
                      href={whatsappHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-whatsapp-outline btn-sm"
                    >
                      Abrir WhatsApp
                    </a>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => {
                        triggerFileDownload(
                          sharePngPreviewUrl,
                          `${sanitizeFilename(projectName)}.png`,
                        );
                      }}
                    >
                      Descargar imagen
                    </button>
                  </div>
                </div>
              </div>
            )}

            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Cerrar
              </button>
            </div>
          </div>
        )}

        {tab === 'png' && (
          <div className="export-tab-panel">
            <div className="export-options-bar">
              <div className="segmented-control" role="group" aria-label="Estilo de imagen PNG">
                {(['realistic', 'ironed', 'flat'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    className={`segmented-btn ${pngViewMode === mode ? 'is-active' : ''}`}
                    onClick={() => setPngViewMode(mode)}
                  >
                    {mode === 'realistic' ? 'Realista' : mode === 'ironed' ? 'Planchado' : 'Plano'}
                  </button>
                ))}
              </div>
              <label className="inventory-filter-check">
                <input
                  type="checkbox"
                  checked={pngShowSymbols}
                  onChange={(e) => setPngShowSymbols(e.target.checked)}
                />
                <span>Símbolos</span>
              </label>
              <label className="inventory-filter-check">
                <input
                  type="checkbox"
                  checked={pngIncludeLegend}
                  onChange={(e) => setPngIncludeLegend(e.target.checked)}
                />
                <span>Leyenda y recuento</span>
              </label>
            </div>

            <div className="png-preview-stage">
              {pngPreviewUrl ? (
                <img
                  src={pngPreviewUrl}
                  alt={`Vista previa PNG de ${projectName}`}
                  className="png-preview-img"
                />
              ) : (
                <p className="empty-hint">Vista previa lista al descargar el archivo PNG.</p>
              )}
            </div>

            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Cerrar
              </button>
              <button type="button" className="btn btn-primary" onClick={handleDownloadPng}>
                Descargar PNG
              </button>
            </div>
          </div>
        )}

        {tab === 'print' && (
          <div className="export-tab-panel">
            <div className="share-summary-box">
              <strong>
                Escala física real 1:1 — {printLayout.beadDiameterMm.toString().replace('.', ',')}{' '}
                mm por pivote
              </strong>
              <span>
                {printLayout.tiles.length}{' '}
                {printLayout.tiles.length === 1 ? 'hoja A4' : 'hojas A4 (con marcas de unión)'} ·
                Orientación {printLayout.orientation === 'portrait' ? 'vertical' : 'horizontal'} ·
                Incluye regla de calibración de 5 cm
              </span>
            </div>

            {printError && (
              <div className="import-error" role="alert">
                {printError}
              </div>
            )}

            <div className="export-options-bar">
              <div className="segmented-control" role="group" aria-label="Color de impresión">
                <button
                  type="button"
                  className={`segmented-btn ${printColorMode === 'color' ? 'is-active' : ''}`}
                  onClick={() => setPrintColorMode('color')}
                >
                  A color
                </button>
                <button
                  type="button"
                  className={`segmented-btn ${printColorMode === 'bw' ? 'is-active' : ''}`}
                  onClick={() => setPrintColorMode('bw')}
                >
                  Blanco y negro
                </button>
              </div>
              <label className="inventory-filter-check">
                <input
                  type="checkbox"
                  checked={printShowSymbols}
                  onChange={(e) => setPrintShowSymbols(e.target.checked)}
                />
                <span>Códigos/símbolos</span>
              </label>
              <label className="inventory-filter-check">
                <input
                  type="checkbox"
                  checked={printShowEmptyPins}
                  onChange={(e) => setPrintShowEmptyPins(e.target.checked)}
                />
                <span>Pivotes vacíos</span>
              </label>
              <label className="inventory-filter-check">
                <input
                  type="checkbox"
                  checked={printIncludeSummary}
                  onChange={(e) => setPrintIncludeSummary(e.target.checked)}
                />
                <span>Hoja resumen de cuentas</span>
              </label>
            </div>

            <div className="print-preview-sheet">
              <div className="print-preview-ruler" dangerouslySetInnerHTML={{ __html: rulerSvg }} />
              <div
                className="print-preview-svg"
                dangerouslySetInnerHTML={{ __html: firstTilePreviewSvg }}
              />
            </div>

            <p className="share-hint">
              Al imprimir o guardar como PDF, elige <strong>Escala 100 % / Tamaño real</strong> (sin
              «Ajustar a página») y mide la regla superior para comprobar que mide exactamente 5 cm.
            </p>

            <div className="modal-actions">
              <button type="button" className="btn btn-secondary" onClick={onClose}>
                Cerrar
              </button>
              <button type="button" className="btn btn-primary" onClick={handlePrint1to1}>
                Imprimir / Guardar PDF 1:1
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
