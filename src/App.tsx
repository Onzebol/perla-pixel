import { useCallback, useEffect, useState } from 'react';
import './App.css';
import type { DrawingTool } from './domain/drawing';
import {
  clearActiveAutosave,
  decodeProjectFromShareToken,
  extractShareTokenFromHash,
  loadActiveAutosave,
  saveActiveAutosave,
  type SharedProjectData,
} from './domain/project';
import { BoardPickerModal } from './features/board-picker';
import {
  BoardCanvas,
  ConfirmDialog,
  EditorToolbar,
  PaletteDock,
  PixelTextModal,
  TopBar,
} from './features/editor';
import { ExportPrintModal, ProjectsModal } from './features/export-print';
import { ImageImportModal } from './features/image-import';
import { PaletteManagerModal } from './features/palette';
import { PwaUpdateToast, useWakeLock } from './features/pwa';
import {
  extractClipboardImage,
  loadTracingAssetFromBlob,
  TracingImageModal,
} from './features/tracing';
import {
  getActivePalette,
  useEditorStore,
  usePaletteStore,
  useProjectsStore,
  useTracingStore,
} from './store';

const TOOL_SHORTCUTS: Record<string, DrawingTool> = {
  b: 'pencil',
  h: 'pan',
  m: 'move-design',
  e: 'eraser',
  g: 'fill',
  i: 'eyedropper',
  l: 'line',
  r: 'rectangle',
  c: 'circle',
};

function clearUrlHash() {
  if (typeof window === 'undefined') return;
  try {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  } catch {
    // Ignore restricted history environments
  }
}

function applySharedProjectToStores(project: SharedProjectData, name?: string) {
  const paletteStore = usePaletteStore.getState();
  if (project.customPalette) {
    paletteStore.importCustomPalette(project.customPalette);
  } else {
    paletteStore.setActivePalette(project.paletteId);
  }

  const editorStore = useEditorStore.getState();
  editorStore.loadProject({
    boardConfig: project.boardConfig,
    beadSize: project.beadSize,
    beads: project.beads,
  });

  if (name) {
    useProjectsStore.getState().setCurrentMeta({ name });
  }

  const activePalette = getActivePalette(usePaletteStore.getState());
  const firstColor = activePalette.colors[0];
  if (firstColor && !activePalette.colors.some((c) => c.id === editorStore.activeColorId)) {
    editorStore.setActiveColor(firstColor.id);
  }
}

interface InitialShareBoot {
  pending: SharedProjectData | null;
  notice: { kind: 'success' | 'error'; text: string } | null;
}

function consumeInitialBootState(): InitialShareBoot {
  if (typeof window === 'undefined') {
    return { pending: null, notice: null };
  }

  // 1. Check incoming shared URL (#p=...)
  const token = extractShareTokenFromHash(window.location.hash);
  if (token) {
    const decoded = decodeProjectFromShareToken(token);
    clearUrlHash();

    if (!decoded.ok) {
      return { pending: null, notice: { kind: 'error', text: decoded.error } };
    }

    const existingCount = Object.keys(useEditorStore.getState().beads).length;
    if (existingCount > 0) {
      return { pending: decoded.project, notice: null };
    }

    applySharedProjectToStores(decoded.project, 'Diseño compartido');
    const count = Object.keys(decoded.project.beads).length;
    return {
      pending: null,
      notice: {
        kind: 'success',
        text: `Diseño compartido cargado (${count} ${count === 1 ? 'cuenta' : 'cuentas'}).`,
      },
    };
  }

  // 2. Otherwise recover autosaved project if editor is currently clean
  if (Object.keys(useEditorStore.getState().beads).length === 0) {
    const autosaved = loadActiveAutosave();
    if (autosaved && Object.keys(autosaved.beads).length > 0) {
      applySharedProjectToStores(autosaved);
      useProjectsStore.getState().setCurrentMeta({
        id: autosaved.id,
        name: autosaved.name,
        createdAt: autosaved.createdAt,
      });
    }
  }

  return { pending: null, notice: null };
}

export function App() {
  // Keep phone/tablet screen awake while Perla Pixel is open
  useWakeLock(true);

  const [initialBoot] = useState<InitialShareBoot>(consumeInitialBootState);
  const [boardPickerOpen, setBoardPickerOpen] = useState(false);
  const [projectsModalOpen, setProjectsModalOpen] = useState(false);
  const [imageImportModalOpen, setImageImportModalOpen] = useState(false);
  const [tracingModalOpen, setTracingModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [pixelTextModalOpen, setPixelTextModalOpen] = useState(false);
  const [paletteManagerTab, setPaletteManagerTab] = useState<
    'brands' | 'inventory' | 'custom' | null
  >(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [pendingSharedProject, setPendingSharedProject] = useState<SharedProjectData | null>(
    initialBoot.pending,
  );
  const [shareNotice, setShareNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(initialBoot.notice);

  const boardConfig = useEditorStore((s) => s.boardConfig);
  const beadSize = useEditorStore((s) => s.beadSize);
  const beads = useEditorStore((s) => s.beads);
  const clearBoard = useEditorStore((s) => s.clearBoard);

  const activePaletteId = usePaletteStore((s) => s.activePaletteId);
  const customPalettes = usePaletteStore((s) => s.customPalettes);

  // Automatic local persistence whenever the active design changes + synchronous flush on reload/update
  useEffect(() => {
    if (Object.keys(beads).length === 0) {
      clearActiveAutosave();
      return;
    }

    const flushSync = () => {
      const editor = useEditorStore.getState();
      if (Object.keys(editor.beads).length === 0) return;
      const palette = getActivePalette(usePaletteStore.getState());
      const proj = useProjectsStore.getState();
      saveActiveAutosave({
        id: proj.currentProjectId,
        name: proj.currentProjectName,
        createdAt: proj.currentCreatedAt,
        updatedAt: new Date().toISOString(),
        boardConfig: editor.boardConfig,
        beadSize: editor.beadSize,
        paletteId: palette.id,
        ...(palette.isCustom ? { customPalette: palette } : {}),
        beads: { ...editor.beads },
      });
    };

    const timer = window.setTimeout(() => {
      const palette = getActivePalette({ activePaletteId, customPalettes });
      void useProjectsStore.getState().saveSnapshot({
        boardConfig,
        beadSize,
        paletteId: palette.id,
        ...(palette.isCustom ? { customPalette: palette } : {}),
        beads: { ...beads },
      });
    }, 450);

    window.addEventListener('pagehide', flushSync);
    window.addEventListener('beforeunload', flushSync);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pagehide', flushSync);
      window.removeEventListener('beforeunload', flushSync);
    };
  }, [activePaletteId, beadSize, beads, boardConfig, customPalettes]);

  const handleOpenTracing = () => {
    const tracing = useTracingStore.getState();
    if (tracing.image) {
      tracing.setAdjusting(!tracing.isAdjusting);
    } else {
      setTracingModalOpen(true);
    }
  };

  const handleIncomingHash = useCallback(() => {
    const token = extractShareTokenFromHash(window.location.hash);
    if (!token) return;

    const decoded = decodeProjectFromShareToken(token);
    clearUrlHash();

    if (!decoded.ok) {
      setShareNotice({ kind: 'error', text: decoded.error });
      return;
    }

    const existingCount = Object.keys(useEditorStore.getState().beads).length;
    if (existingCount > 0) {
      setPendingSharedProject(decoded.project);
      return;
    }

    applySharedProjectToStores(decoded.project, 'Diseño compartido');
    const count = Object.keys(decoded.project.beads).length;
    setShareNotice({
      kind: 'success',
      text: `Diseño compartido cargado (${count} ${count === 1 ? 'cuenta' : 'cuentas'}).`,
    });
  }, []);

  useEffect(() => {
    window.addEventListener('hashchange', handleIncomingHash);
    return () => window.removeEventListener('hashchange', handleIncomingHash);
  }, [handleIncomingHash]);

  useEffect(() => {
    if (!shareNotice || shareNotice.kind === 'error') return;
    const timer = window.setTimeout(() => setShareNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [shareNotice]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      ) {
        return;
      }

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          useEditorStore.getState().redo();
        } else {
          useEditorStore.getState().undo();
        }
        return;
      }

      if (mod && key === 'y') {
        e.preventDefault();
        useEditorStore.getState().redo();
        return;
      }

      if (
        !mod &&
        !e.altKey &&
        !boardPickerOpen &&
        !projectsModalOpen &&
        !imageImportModalOpen &&
        !tracingModalOpen &&
        !exportModalOpen &&
        !pixelTextModalOpen &&
        !clearConfirmOpen &&
        !pendingSharedProject &&
        !paletteManagerTab
      ) {
        if (useEditorStore.getState().tool === 'move-design') {
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            useEditorStore.getState().nudgeDesign(-1, 0);
            return;
          }
          if (e.key === 'ArrowRight') {
            e.preventDefault();
            useEditorStore.getState().nudgeDesign(1, 0);
            return;
          }
          if (e.key === 'ArrowUp') {
            e.preventDefault();
            useEditorStore.getState().nudgeDesign(0, -1);
            return;
          }
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            useEditorStore.getState().nudgeDesign(0, 1);
            return;
          }
        }
        if (key === 't' && useTracingStore.getState().image) {
          e.preventDefault();
          useTracingStore.getState().toggleVisible();
          return;
        }
        const nextTool = TOOL_SHORTCUTS[key];
        if (nextTool) {
          e.preventDefault();
          useEditorStore.getState().setTool(nextTool);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    boardPickerOpen,
    clearConfirmOpen,
    exportModalOpen,
    imageImportModalOpen,
    paletteManagerTab,
    pendingSharedProject,
    pixelTextModalOpen,
    projectsModalOpen,
    tracingModalOpen,
  ]);

  // Allow pasting an image directly onto the editor with Ctrl+V / Cmd+V to use it as tracing underlay
  useEffect(() => {
    const onGlobalPaste = (e: ClipboardEvent) => {
      if (
        boardPickerOpen ||
        projectsModalOpen ||
        imageImportModalOpen ||
        tracingModalOpen ||
        exportModalOpen ||
        pixelTextModalOpen ||
        clearConfirmOpen ||
        pendingSharedProject ||
        paletteManagerTab
      ) {
        return;
      }

      const target = e.target;
      if (
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        (target instanceof HTMLElement && target.isContentEditable)
      ) {
        return;
      }

      const extracted = extractClipboardImage(e.clipboardData);
      if (!extracted || extracted.kind !== 'file') return;

      e.preventDefault();
      void loadTracingAssetFromBlob(extracted.file, extracted.file.name || 'Imagen pegada')
        .then((asset) => {
          useTracingStore.getState().setImage(asset, useEditorStore.getState().board.bounds);
          setShareNotice({
            kind: 'success',
            text: 'Imagen pegada como fondo para calcar. Arrastra o usa la rueda para ajustarla.',
          });
        })
        .catch((err: unknown) => {
          setShareNotice({
            kind: 'error',
            text:
              err instanceof Error ? err.message : 'No se pudo cargar la imagen del portapapeles.',
          });
        });
    };

    window.addEventListener('paste', onGlobalPaste);
    return () => window.removeEventListener('paste', onGlobalPaste);
  }, [
    boardPickerOpen,
    clearConfirmOpen,
    exportModalOpen,
    imageImportModalOpen,
    paletteManagerTab,
    pendingSharedProject,
    pixelTextModalOpen,
    projectsModalOpen,
    tracingModalOpen,
  ]);

  return (
    <div className="app-workbench">
      <TopBar
        onOpenBoardPicker={() => setBoardPickerOpen(true)}
        onOpenProjects={() => setProjectsModalOpen(true)}
        onOpenImageImport={() => setImageImportModalOpen(true)}
        onOpenTracing={handleOpenTracing}
        onOpenExport={() => setExportModalOpen(true)}
        onRequestClear={() => setClearConfirmOpen(true)}
      />

      <main className="editor-workspace">
        <EditorToolbar onOpenPixelText={() => setPixelTextModalOpen(true)} />
        <BoardCanvas onOpenTracingModal={() => setTracingModalOpen(true)} />
        <PaletteDock onOpenPaletteManager={(tab = 'inventory') => setPaletteManagerTab(tab)} />
      </main>

      <BoardPickerModal open={boardPickerOpen} onClose={() => setBoardPickerOpen(false)} />

      <ProjectsModal open={projectsModalOpen} onClose={() => setProjectsModalOpen(false)} />

      <ImageImportModal
        open={imageImportModalOpen}
        onClose={() => setImageImportModalOpen(false)}
      />

      <TracingImageModal open={tracingModalOpen} onClose={() => setTracingModalOpen(false)} />

      <ExportPrintModal open={exportModalOpen} onClose={() => setExportModalOpen(false)} />

      <PixelTextModal open={pixelTextModalOpen} onClose={() => setPixelTextModalOpen(false)} />

      <PaletteManagerModal
        open={paletteManagerTab !== null}
        initialTab={paletteManagerTab ?? 'inventory'}
        onClose={() => setPaletteManagerTab(null)}
      />

      <ConfirmDialog
        open={clearConfirmOpen}
        title="¿Limpiar toda la placa?"
        message="Se quitarán todas las cuentas del diseño actual. Podrás recuperarlo con Deshacer si cambias de idea."
        onClose={() => setClearConfirmOpen(false)}
        actions={[
          {
            label: 'Cancelar',
            variant: 'secondary',
            onClick: () => setClearConfirmOpen(false),
          },
          {
            label: 'Limpiar placa',
            variant: 'danger',
            onClick: () => {
              clearBoard();
              setClearConfirmOpen(false);
            },
          },
        ]}
      />

      <ConfirmDialog
        open={pendingSharedProject !== null}
        title="¿Abrir diseño compartido?"
        message="Ya tienes cuentas colocadas en la placa actual. Si abres el enlace compartido se reemplazará el diseño actual."
        onClose={() => setPendingSharedProject(null)}
        actions={[
          {
            label: 'Cancelar',
            variant: 'secondary',
            onClick: () => setPendingSharedProject(null),
          },
          {
            label: 'Abrir diseño compartido',
            variant: 'primary',
            onClick: () => {
              if (!pendingSharedProject) return;
              applySharedProjectToStores(pendingSharedProject, 'Diseño compartido');
              const count = Object.keys(pendingSharedProject.beads).length;
              setPendingSharedProject(null);
              setShareNotice({
                kind: 'success',
                text: `Diseño compartido cargado (${count} ${count === 1 ? 'cuenta' : 'cuentas'}).`,
              });
            },
          },
        ]}
      />

      {shareNotice && (
        <div
          className={`share-notice-toast is-${shareNotice.kind}`}
          role={shareNotice.kind === 'error' ? 'alert' : 'status'}
          aria-live="polite"
        >
          <span>{shareNotice.text}</span>
          <button
            type="button"
            className="tracing-chip-icon"
            aria-label="Cerrar aviso"
            onClick={() => setShareNotice(null)}
          >
            ✕
          </button>
        </div>
      )}

      <PwaUpdateToast />
    </div>
  );
}
