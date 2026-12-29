import { useEffect, useRef, useState } from 'react';
import {
  BEAD_SIZE_LABELS,
  formatDimensionsCm,
  getPhysicalDimensions,
  isOwnedBoardKind,
} from '../../domain/boards';
import { BOARD_BASE_THEMES, type ViewMode } from '../../domain/drawing';
import { useEditorStore, useTracingStore } from '../../store';
import { usePwaInstall } from '../pwa';
import {
  FolderIcon,
  GridBoardIcon,
  ImageImportIcon,
  InstallAppIcon,
  RedoIcon,
  ShareIcon,
  TrashIcon,
  UndoIcon,
  ViewOptionsIcon,
} from './Icons';

interface TopBarProps {
  readonly onOpenBoardPicker: () => void;
  readonly onOpenProjects: () => void;
  readonly onOpenImageImport: () => void;
  readonly onOpenTracing: () => void;
  readonly onOpenExport: () => void;
  readonly onRequestClear: () => void;
}

const VIEW_MODES: ReadonlyArray<{ id: ViewMode; label: string }> = [
  { id: 'realistic', label: 'Realista' },
  { id: 'ironed', label: 'Planchado' },
  { id: 'flat', label: 'Plano' },
];

export function TopBar({
  onOpenBoardPicker,
  onOpenProjects,
  onOpenImageImport,
  onOpenTracing,
  onOpenExport,
  onRequestClear,
}: TopBarProps) {
  const board = useEditorStore((s) => s.board);
  const beadSize = useEditorStore((s) => s.beadSize);
  const beadCount = useEditorStore((s) => Object.keys(s.beads).length);
  const viewMode = useEditorStore((s) => s.viewMode);
  const boardTheme = useEditorStore((s) => s.boardTheme);
  const showSymbols = useEditorStore((s) => s.showSymbols);
  const showGuides = useEditorStore((s) => s.showGuides);
  const canUndo = useEditorStore((s) => s.past.length > 0);
  const canRedo = useEditorStore((s) => s.future.length > 0);
  const hasTracingImage = useTracingStore((s) => s.image !== null);
  const isAdjustingTracing = useTracingStore((s) => s.isAdjusting);

  const setViewMode = useEditorStore((s) => s.setViewMode);
  const setBoardTheme = useEditorStore((s) => s.setBoardTheme);
  const setShowSymbols = useEditorStore((s) => s.setShowSymbols);
  const setShowGuides = useEditorStore((s) => s.setShowGuides);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const { canInstall, promptInstall } = usePwaInstall();

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen]);

  const dimsLabel = formatDimensionsCm(getPhysicalDimensions(board, beadSize));
  const logoSrc = `${import.meta.env.BASE_URL}favicon.svg`;

  return (
    <header className="top-bar">
      <div className="top-bar-left">
        <div className="brand-lockup">
          <img src={logoSrc} alt="" className="brand-icon" width={30} height={30} />
          <h1 className="brand-title">Perla Pixel</h1>
        </div>

        <button
          type="button"
          className="board-selector-btn"
          onClick={onOpenBoardPicker}
          title="Cambiar tipo de base, dimensiones o tamaño de abalorio"
        >
          <GridBoardIcon className="btn-icon" />
          <span className="board-selector-text">
            <strong>
              {isOwnedBoardKind(board.config.kind) && (
                <span
                  className="board-owned-inline-star"
                  title="Tu placa real"
                  aria-label="Tu placa real"
                >
                  ★
                </span>
              )}
              {board.name}
            </strong>
            <span className="board-selector-meta">
              {BEAD_SIZE_LABELS[beadSize].name} · {dimsLabel}
            </span>
          </span>
        </button>
      </div>

      <div className="top-bar-center">
        <div className="segmented-control" role="group" aria-label="Modo de visualización">
          {VIEW_MODES.map((mode) => (
            <button
              key={mode.id}
              type="button"
              className={`segmented-btn ${viewMode === mode.id ? 'is-active' : ''}`}
              aria-pressed={viewMode === mode.id}
              onClick={() => setViewMode(mode.id)}
            >
              {mode.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className={`pill-toggle ${showSymbols ? 'is-active' : ''}`}
          aria-pressed={showSymbols}
          title="Mostrar códigos y símbolos de color sobre cada cuenta"
          onClick={() => setShowSymbols(!showSymbols)}
        >
          Símbolos
        </button>

        <button
          type="button"
          className={`pill-toggle ${showGuides ? 'is-active' : ''}`}
          aria-pressed={showGuides}
          title="Mostrar coordenadas (1, 2, 3...) y guías cada 5 pivotes"
          onClick={() => setShowGuides(!showGuides)}
        >
          Guías 5×5
        </button>

        <div className="board-theme-picker" role="group" aria-label="Color de fondo de la base">
          {BOARD_BASE_THEMES.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`board-theme-dot ${boardTheme === t.id ? 'is-active' : ''}`}
              aria-label={t.label}
              aria-pressed={boardTheme === t.id}
              title={`Cambiar fondo: ${t.label}`}
              style={{ backgroundColor: t.swatchHex }}
              onClick={() => setBoardTheme(t.id)}
            />
          ))}
        </div>
      </div>

      <div className="top-bar-right">
        <button
          type="button"
          className="import-trigger-btn"
          title="Mis diseños guardados y archivos .perlapixel"
          onClick={onOpenProjects}
        >
          <FolderIcon className="btn-icon" />
          <span className="import-trigger-label">Proyectos</span>
        </button>

        <button
          type="button"
          className="import-trigger-btn"
          title="Convertir una imagen o foto automáticamente en abalorios"
          onClick={onOpenImageImport}
        >
          <ImageImportIcon className="btn-icon" />
          <span className="import-trigger-label">Imagen</span>
        </button>

        <button
          type="button"
          className={`import-trigger-btn ${hasTracingImage || isAdjustingTracing ? 'is-active' : ''}`}
          title="Colocar o ajustar una imagen de fondo para calcar"
          onClick={onOpenTracing}
        >
          <ImageImportIcon className="btn-icon" />
          <span className="import-trigger-label">Calco</span>
        </button>

        <button
          type="button"
          className="import-trigger-btn"
          title="Compartir enlace, exportar PNG o imprimir plantilla 1:1"
          onClick={onOpenExport}
        >
          <ShareIcon className="btn-icon" />
          <span className="import-trigger-label">Exportar</span>
        </button>

        {canInstall && (
          <button
            type="button"
            className="install-app-btn"
            title="Instalar Perla Pixel como aplicación"
            onClick={() => {
              void promptInstall();
            }}
          >
            <InstallAppIcon className="btn-icon" />
            <span className="install-label">Instalar</span>
          </button>
        )}

        <div className="history-group" role="group" aria-label="Historial">
          <button
            type="button"
            className="icon-action-btn"
            aria-label="Deshacer"
            title="Deshacer (Ctrl+Z)"
            disabled={!canUndo}
            onClick={undo}
          >
            <UndoIcon className="btn-icon" />
          </button>
          <button
            type="button"
            className="icon-action-btn"
            aria-label="Rehacer"
            title="Rehacer (Ctrl+Y)"
            disabled={!canRedo}
            onClick={redo}
          >
            <RedoIcon className="btn-icon" />
          </button>
        </div>

        <div className="mobile-view-menu-wrap" ref={menuRef}>
          <button
            type="button"
            className={`icon-action-btn mobile-view-btn ${mobileMenuOpen || showSymbols || showGuides ? 'is-highlighted' : ''}`}
            aria-label="Opciones de vista"
            aria-expanded={mobileMenuOpen}
            title="Opciones de vista, símbolos y guías"
            onClick={() => setMobileMenuOpen((v) => !v)}
          >
            <ViewOptionsIcon className="btn-icon" />
          </button>

          {mobileMenuOpen && (
            <div className="mobile-view-popover" role="region" aria-label="Opciones de vista">
              <span className="popover-label">Modo de vista</span>
              <div className="segmented-control popover-segmented">
                {VIEW_MODES.map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    className={`segmented-btn ${viewMode === mode.id ? 'is-active' : ''}`}
                    aria-pressed={viewMode === mode.id}
                    onClick={() => setViewMode(mode.id)}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                className={`pill-toggle popover-symbols-btn ${showSymbols ? 'is-active' : ''}`}
                aria-pressed={showSymbols}
                onClick={() => setShowSymbols(!showSymbols)}
              >
                {showSymbols ? 'Ocultar símbolos y códigos' : 'Mostrar símbolos y códigos'}
              </button>
              <button
                type="button"
                className={`pill-toggle popover-symbols-btn ${showGuides ? 'is-active' : ''}`}
                aria-pressed={showGuides}
                onClick={() => setShowGuides(!showGuides)}
              >
                {showGuides ? 'Ocultar coordenadas y guías 5×5' : 'Mostrar coordenadas y guías 5×5'}
              </button>
              <span className="popover-label">Color de fondo de la base</span>
              <div
                className="board-theme-picker popover-theme-picker"
                role="group"
                aria-label="Color de fondo de la base en móvil"
              >
                {BOARD_BASE_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`board-theme-dot ${boardTheme === t.id ? 'is-active' : ''}`}
                    aria-label={t.label}
                    aria-pressed={boardTheme === t.id}
                    title={t.label}
                    style={{ backgroundColor: t.swatchHex }}
                    onClick={() => setBoardTheme(t.id)}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          className="icon-action-btn danger-action-btn"
          aria-label="Limpiar placa"
          title="Limpiar placa"
          disabled={beadCount === 0}
          onClick={onRequestClear}
        >
          <TrashIcon className="btn-icon" />
        </button>
      </div>
    </header>
  );
}
