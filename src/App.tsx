import { useEffect, useState } from 'react';
import './App.css';
import type { DrawingTool } from './domain/drawing';
import { BoardPickerModal } from './features/board-picker';
import { BoardCanvas, ConfirmDialog, EditorToolbar, PaletteDock, TopBar } from './features/editor';
import { PaletteManagerModal } from './features/palette';
import { PwaUpdateToast } from './features/pwa';
import { TracingImageModal } from './features/tracing';
import { useEditorStore, useTracingStore } from './store';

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

export function App() {
  const [boardPickerOpen, setBoardPickerOpen] = useState(false);
  const [tracingModalOpen, setTracingModalOpen] = useState(false);
  const [paletteManagerTab, setPaletteManagerTab] = useState<
    'brands' | 'inventory' | 'custom' | null
  >(null);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  const clearBoard = useEditorStore((s) => s.clearBoard);

  const handleOpenTracing = () => {
    const tracing = useTracingStore.getState();
    if (tracing.image) {
      tracing.setAdjusting(!tracing.isAdjusting);
    } else {
      setTracingModalOpen(true);
    }
  };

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
        !clearConfirmOpen &&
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
  }, [boardPickerOpen, clearConfirmOpen, paletteManagerTab, tracingModalOpen]);

  return (
    <div className="app-workbench">
      <TopBar
        onOpenBoardPicker={() => setBoardPickerOpen(true)}
        onOpenTracing={handleOpenTracing}
        onRequestClear={() => setClearConfirmOpen(true)}
      />

      <main className="editor-workspace">
        <EditorToolbar />
        <BoardCanvas onOpenTracingModal={() => setTracingModalOpen(true)} />
        <PaletteDock onOpenPaletteManager={(tab = 'inventory') => setPaletteManagerTab(tab)} />
      </main>

      <BoardPickerModal open={boardPickerOpen} onClose={() => setBoardPickerOpen(false)} />

      <TracingImageModal open={tracingModalOpen} onClose={() => setTracingModalOpen(false)} />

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

      <PwaUpdateToast />
    </div>
  );
}
