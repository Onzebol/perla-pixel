import { useCallback, useEffect, useState } from 'react';
import './App.css';
import type { DrawingTool } from './domain/drawing';
import {
  decodeProjectFromShareToken,
  extractShareTokenFromHash,
  type SharedProjectData,
} from './domain/project';
import { BoardPickerModal } from './features/board-picker';
import { BoardCanvas, ConfirmDialog, EditorToolbar, PaletteDock, TopBar } from './features/editor';
import { ShareModal } from './features/export-print';
import { PaletteManagerModal } from './features/palette';
import { PwaUpdateToast } from './features/pwa';
import { TracingImageModal } from './features/tracing';
import { getActivePalette, useEditorStore, usePaletteStore, useTracingStore } from './store';

const TOOL_SHORTCUTS: Record<string, DrawingTool> = {
  b: 'pencil',
  h: 'pan',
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

function applySharedProjectToStores(project: SharedProjectData) {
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

  // Ensure active color belongs to the loaded palette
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

function consumeInitialShareHash(): InitialShareBoot {
  if (typeof window === 'undefined') {
    return { pending: null, notice: null };
  }
  const token = extractShareTokenFromHash(window.location.hash);
  if (!token) {
    return { pending: null, notice: null };
  }

  const decoded = decodeProjectFromShareToken(token);
  clearUrlHash();

  if (!decoded.ok) {
    return { pending: null, notice: { kind: 'error', text: decoded.error } };
  }

  const existingCount = Object.keys(useEditorStore.getState().beads).length;
  if (existingCount > 0) {
    return { pending: decoded.project, notice: null };
  }

  applySharedProjectToStores(decoded.project);
  const count = Object.keys(decoded.project.beads).length;
  return {
    pending: null,
    notice: {
      kind: 'success',
      text: `Diseño compartido cargado (${count} ${count === 1 ? 'cuenta' : 'cuentas'}).`,
    },
  };
}

export function App() {
  const [initialShare] = useState<InitialShareBoot>(consumeInitialShareHash);
  const [boardPickerOpen, setBoardPickerOpen] = useState(false);
  const [tracingModalOpen, setTracingModalOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [paletteManagerTab, setPaletteManagerTab] = useState<
    'brands' | 'inventory' | 'custom' | null
  >(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [pendingSharedProject, setPendingSharedProject] = useState<SharedProjectData | null>(
    initialShare.pending,
  );
  const [shareNotice, setShareNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(initialShare.notice);

  const clearBoard = useEditorStore((s) => s.clearBoard);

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

    applySharedProjectToStores(decoded.project);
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
        !tracingModalOpen &&
        !shareModalOpen &&
        !clearConfirmOpen &&
        !pendingSharedProject &&
        !paletteManagerTab
      ) {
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
    paletteManagerTab,
    pendingSharedProject,
    shareModalOpen,
    tracingModalOpen,
  ]);

  return (
    <div className="app-workbench">
      <TopBar
        onOpenBoardPicker={() => setBoardPickerOpen(true)}
        onOpenTracing={handleOpenTracing}
        onOpenShare={() => setShareModalOpen(true)}
        onRequestClear={() => setClearConfirmOpen(true)}
      />

      <main className="editor-workspace">
        <EditorToolbar />
        <BoardCanvas onOpenTracingModal={() => setTracingModalOpen(true)} />
        <PaletteDock onOpenPaletteManager={(tab = 'inventory') => setPaletteManagerTab(tab)} />
      </main>

      <BoardPickerModal open={boardPickerOpen} onClose={() => setBoardPickerOpen(false)} />

      <TracingImageModal open={tracingModalOpen} onClose={() => setTracingModalOpen(false)} />

      <ShareModal open={shareModalOpen} onClose={() => setShareModalOpen(false)} />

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
              applySharedProjectToStores(pendingSharedProject);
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
